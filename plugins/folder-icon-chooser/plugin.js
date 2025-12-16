exports.version = 1.2
exports.description = "Admin actions to create folder.ico from .ico or from embedded PE icons"
exports.apiRequired = 8.87

exports.frontend_js = 'main.js'

exports.init = async api => {
  const fs = require('fs')
  const fsp = fs.promises
  const path = require('path')
  const { getCurrentUsername } = api.require('./auth')

  const API_SET_FROM_ICO = `${api.Const.API_URI}set_folder_icon`
  const API_SET_FROM_PE = `${api.Const.API_URI}set_folder_icon_from_exe`

  function readU16(buf, off) { return buf.readUInt16LE(off) }
  function readU32(buf, off) { return buf.readUInt32LE(off) }

  function rvaToOffset(buf, sections, rva) {
    for (const s of sections) {
      const start = s.VirtualAddress >>> 0
      const end = (start + Math.max(s.VirtualSize >>> 0, s.SizeOfRawData >>> 0)) >>> 0
      if ((rva >>> 0) >= start && (rva >>> 0) < end)
        return (s.PointerToRawData + ((rva >>> 0) - start)) >>> 0
    }
    return null
  }

  function parsePeSections(buf) {
    if (buf.length < 0x40) throw new Error('file_too_small')
    if (buf.toString('ascii', 0, 2) !== 'MZ') throw new Error('not_pe_mz')
    const e_lfanew = readU32(buf, 0x3c)
    if (e_lfanew + 4 > buf.length) throw new Error('bad_pe_header')
    if (buf.toString('ascii', e_lfanew, e_lfanew + 4) !== 'PE\u0000\u0000') throw new Error('not_pe')

    const fileHdrOff = e_lfanew + 4
    const numberOfSections = readU16(buf, fileHdrOff + 2)
    const sizeOfOptionalHeader = readU16(buf, fileHdrOff + 16)
    const optOff = fileHdrOff + 20
    const optMagic = readU16(buf, optOff)
    const isPE32Plus = optMagic === 0x20b
    const dataDirOff = optOff + (isPE32Plus ? 112 : 96)

    const resourceDirIndex = 2
    const resourceRva = readU32(buf, dataDirOff + resourceDirIndex * 8)

    const sectionsOff = optOff + sizeOfOptionalHeader
    const sections = []
    for (let i = 0; i < numberOfSections; i++) {
      const off = sectionsOff + i * 40
      if (off + 40 > buf.length) break
      sections.push({
        VirtualSize: readU32(buf, off + 8),
        VirtualAddress: readU32(buf, off + 12),
        SizeOfRawData: readU32(buf, off + 16),
        PointerToRawData: readU32(buf, off + 20),
      })
    }

    return { sections, resourceRva }
  }

  function parseResourceDirectory(buf, resBase, dirOffRel) {
    const dirOff = resBase + dirOffRel
    if (dirOff + 16 > buf.length) throw new Error('bad_resource_dir')
    const numberOfNamed = readU16(buf, dirOff + 12)
    const numberOfId = readU16(buf, dirOff + 14)
    const total = numberOfNamed + numberOfId

    const entries = []
    let entOff = dirOff + 16
    for (let i = 0; i < total; i++) {
      if (entOff + 8 > buf.length) break
      const nameOrId = readU32(buf, entOff)
      const offsetToData = readU32(buf, entOff + 4)
      const isName = !!(nameOrId & 0x80000000)
      const id = isName ? null : (nameOrId & 0xffff)
      const isDir = !!(offsetToData & 0x80000000)
      const offRel = offsetToData & 0x7fffffff
      entries.push({ isName, id, isDir, offRel })
      entOff += 8
    }

    return entries
  }

  function getResourceData(buf, resBase, sections, resourceRva, typeId, resId) {
    const root = parseResourceDirectory(buf, resBase, 0)
    const typeEnt = root.find(e => !e.isName && e.id === typeId && e.isDir)
    if (!typeEnt) return null

    const nameDir = parseResourceDirectory(buf, resBase, typeEnt.offRel)
    const nameEnt = nameDir.find(e => !e.isName && e.id === resId && e.isDir)
    if (!nameEnt) return null

    const langDir = parseResourceDirectory(buf, resBase, nameEnt.offRel)
    const langEnt = langDir.find(e => e && !e.isDir)
    if (!langEnt) return null

    const dataEntryOff = resBase + langEnt.offRel
    if (dataEntryOff + 16 > buf.length) return null

    const dataRva = readU32(buf, dataEntryOff)
    const size = readU32(buf, dataEntryOff + 4)
    const dataOff = rvaToOffset(buf, sections, dataRva)
    if (dataOff === null || dataOff + size > buf.length) return null
    return buf.subarray(dataOff, dataOff + size)
  }

  function extractIcoFromPe(buf) {
    const { sections, resourceRva } = parsePeSections(buf)
    if (!resourceRva) throw new Error('no_resource_dir')
    const resBase = rvaToOffset(buf, sections, resourceRva)
    if (resBase === null) throw new Error('bad_resource_rva')

    const RT_GROUP_ICON = 14
    const RT_ICON = 3

    const root = parseResourceDirectory(buf, resBase, 0)
    const groupType = root.find(e => !e.isName && e.id === RT_GROUP_ICON && e.isDir)
    if (!groupType) throw new Error('no_group_icon')

    const groupNameDir = parseResourceDirectory(buf, resBase, groupType.offRel)
    const groupFirst = groupNameDir.find(e => !e.isName && e.isDir)
    if (!groupFirst) throw new Error('no_group_icon_entry')

    const groupLangDir = parseResourceDirectory(buf, resBase, groupFirst.offRel)
    const groupLang = groupLangDir.find(e => e && !e.isDir)
    if (!groupLang) throw new Error('no_group_icon_lang')

    const groupDataEntryOff = resBase + groupLang.offRel
    const grpDataRva = readU32(buf, groupDataEntryOff)
    const grpSize = readU32(buf, groupDataEntryOff + 4)
    const grpOff = rvaToOffset(buf, sections, grpDataRva)
    if (grpOff === null || grpOff + grpSize > buf.length) throw new Error('bad_group_icon_data')

    const grp = buf.subarray(grpOff, grpOff + grpSize)
    if (grp.length < 6) throw new Error('bad_grp_header')

    const count = readU16(grp, 4)
    if (!count || grp.length < 6 + count * 14) throw new Error('bad_grp_count')

    const images = []
    for (let i = 0; i < count; i++) {
      const o = 6 + i * 14
      const bWidth = grp[o]
      const bHeight = grp[o + 1]
      const bColorCount = grp[o + 2]
      const bReserved = grp[o + 3]
      const wPlanes = readU16(grp, o + 4)
      const wBitCount = readU16(grp, o + 6)
      const nID = readU16(grp, o + 12)
      const data = getResourceData(buf, resBase, sections, resourceRva, RT_ICON, nID)
      if (!data) continue
      images.push({ bWidth, bHeight, bColorCount, bReserved, wPlanes, wBitCount, data })
    }

    if (!images.length) throw new Error('no_icon_images')

    // Build ICO
    const headerSize = 6
    const entrySize = 16
    let offset = headerSize + images.length * entrySize

    const hdr = Buffer.alloc(headerSize)
    hdr.writeUInt16LE(0, 0)
    hdr.writeUInt16LE(1, 2)
    hdr.writeUInt16LE(images.length, 4)

    const entries = Buffer.alloc(images.length * entrySize)
    for (let i = 0; i < images.length; i++) {
      const img = images[i]
      const eo = i * entrySize
      entries[eo] = img.bWidth
      entries[eo + 1] = img.bHeight
      entries[eo + 2] = img.bColorCount
      entries[eo + 3] = img.bReserved
      entries.writeUInt16LE(img.wPlanes, eo + 4)
      entries.writeUInt16LE(img.wBitCount, eo + 6)
      entries.writeUInt32LE(img.data.length, eo + 8)
      entries.writeUInt32LE(offset, eo + 12)
      offset += img.data.length
    }

    return Buffer.concat([hdr, entries, ...images.map(x => Buffer.from(x.data))])
  }

  function getVfsRootFromConfigFile() {
    try {
      const cfgPath = process.env.HFS_CONFIG_FILE || path.join(process.cwd(), 'config.yaml')
      const txt = fs.readFileSync(cfgPath, 'utf8')
      const lines = txt.split(/\r?\n/)
      let inVfs = false
      let vfsIndent = 0
      for (const line of lines) {
        const raw = line
        const trimmed = raw.trim()
        if (!trimmed || trimmed.startsWith('#')) continue
        const indent = raw.match(/^\s*/)[0].length

        if (!inVfs) {
          if (/^vfs\s*:\s*$/.test(trimmed)) {
            inVfs = true
            vfsIndent = indent
          }
          continue
        }
        if (indent <= vfsIndent) break

        const m = trimmed.match(/^source\s*:\s*(.+)\s*$/)
        if (m) {
          let v = m[1].trim()
          if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
          return v
        }
      }
    } catch {}
    return ''
  }

  function safeUriToFsPath(vfsRoot, uri) {
    if (!vfsRoot) throw new Error('VFS root not found')
    if (typeof uri !== 'string') throw new Error('bad uri')

    // Decode a few times safely (handles %2520)
    let decoded = uri
    for (let i = 0; i < 3; i++) {
      try {
        const d = decodeURIComponent(decoded)
        if (d === decoded) break
        decoded = d
      } catch {
        break
      }
    }

    if (!decoded.startsWith('/')) throw new Error('uri must start with /')
    const rel = decoded.replace(/^\/+/, '')

    const fsPath = path.resolve(vfsRoot, rel)
    const rootResolved = path.resolve(vfsRoot)
    if (fsPath !== rootResolved && !fsPath.startsWith(rootResolved + path.sep))
      throw new Error('path traversal')

    return fsPath
  }

  async function fileExists(p) {
    try {
      const st = await fsp.stat(p)
      return st && st.isFile()
    } catch {
      return false
    }
  }

  function readSrcParam(ctx) {
    const fromParams = ctx.state && ctx.state.params && ctx.state.params.src
    const fromQuery = (ctx.query && ctx.query.src) || (ctx.request && ctx.request.query && ctx.request.query.src)
    if (typeof fromParams === 'string') return fromParams
    if (Array.isArray(fromParams) && typeof fromParams[0] === 'string') return fromParams[0]
    if (typeof fromQuery === 'string') return fromQuery
    if (Array.isArray(fromQuery) && typeof fromQuery[0] === 'string') return fromQuery[0]
    return ''
  }

  return {
    async middleware(ctx) {
      const p = (ctx.path || '').toLowerCase()
      const wantIco = p === API_SET_FROM_ICO.toLowerCase()
      const wantPe = p === API_SET_FROM_PE.toLowerCase()
      if (!wantIco && !wantPe) return

      const method = (ctx.method || '').toLowerCase()
      if (method !== 'post') {
        ctx.status = 405
        ctx.body = { ok: false, error: 'method_not_allowed' }
        return ctx.stop()
      }

      const username = getCurrentUsername(ctx)
      if (!ctx.state?.account?.admin) {
        ctx.status = 403
        ctx.body = { ok: false, error: 'forbidden', username: username || '' }
        return ctx.stop()
      }

      const src = readSrcParam(ctx)
      if (!src) {
        ctx.status = 400
        ctx.body = { ok: false, error: 'missing_src', hint: 'Pass ?src=/path/to/file.ico' }
        return ctx.stop()
      }

      const low = src.toLowerCase()
      if (wantIco && !low.endsWith('.ico')) {
        ctx.status = 400
        ctx.body = { ok: false, error: 'not_ico' }
        return ctx.stop()
      }
      if (wantPe && !(low.endsWith('.exe') || low.endsWith('.dll'))) {
        ctx.status = 400
        ctx.body = { ok: false, error: 'not_exe_or_dll' }
        return ctx.stop()
      }

      let vfsRoot = getVfsRootFromConfigFile() || '/mnt/share'
      let srcFs
      try {
        srcFs = safeUriToFsPath(vfsRoot, src)
      } catch (e) {
        ctx.status = 400
        ctx.body = { ok: false, error: 'bad_src', detail: String(e && e.message || e) }
        return ctx.stop()
      }

      if (!(await fileExists(srcFs))) {
        ctx.status = 404
        ctx.body = { ok: false, error: 'src_not_found' }
        return ctx.stop()
      }

      const dstFs = path.join(path.dirname(srcFs), 'folder.ico')

      try {
        if (wantIco) {
          await fsp.copyFile(srcFs, dstFs)
        } else {
          const peBuf = await fsp.readFile(srcFs)
          const icoBuf = extractIcoFromPe(peBuf)
          await fsp.writeFile(dstFs, icoBuf)
        }
      } catch (e) {
        ctx.status = 500
        ctx.body = { ok: false, error: wantPe ? 'extract_failed' : 'copy_failed', detail: String(e && e.message || e) }
        return ctx.stop()
      }

      ctx.status = 200
      ctx.body = { ok: true, src, dst: src.replace(/[^/]*$/, '') + 'folder.ico', mode: wantPe ? 'from_exe' : 'from_ico' }
      return ctx.stop()
    }
  }
}
