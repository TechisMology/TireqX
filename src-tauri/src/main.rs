// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

/// Runs the MCP server over stdio for `tireqx mcp [--no-write]`, otherwise launches the desktop app.
fn main() {
    if std::env::args().nth(1).as_deref() == Some("mcp") {
        if let Err(e) = tireqx_lib::mcp::run(std::env::args().skip(2)) {
            eprintln!("[TireqX MCP] {e}");
            std::process::exit(1);
        }
        return;
    }
    tireqx_lib::run()
}
