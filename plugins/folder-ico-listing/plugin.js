exports.version = 1.0
exports.description = "Show per-folder folder.ico icon in listing"
exports.apiRequired = 8.0

exports.frontend_js = 'main.js'
exports.frontend_css = 'style.css'

exports.config = {
  filename: {
    type: 'string',
    label: 'Filename to probe inside each folder',
    defaultValue: 'folder.ico',
    frontend: true,
  },
}
