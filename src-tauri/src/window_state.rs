//! Persists and safely restores the main desktop window's last size, position, and maximize state.
//!
//! Stored as a small owner-only JSON file inside `app_data_dir` (separated for dev vs release builds)
//! and validated against currently attached monitor rectangles so the window never opens off-screen.

use crate::crypto::restrict_permissions;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::{PhysicalPosition, PhysicalSize, WebviewWindow, WindowEvent};

/// Default minimum window dimensions matching `tauri.conf.json`.
pub const MIN_WINDOW_WIDTH: u32 = 960;
pub const MIN_WINDOW_HEIGHT: u32 = 620;
const DEFAULT_WINDOW_WIDTH: u32 = 1280;
const DEFAULT_WINDOW_HEIGHT: u32 = 820;

/// Serialized geometry of the main desktop window.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowState {
    pub width: u32,
    pub height: u32,
    #[serde(default)]
    pub x: Option<i32>,
    #[serde(default)]
    pub y: Option<i32>,
    #[serde(default)]
    pub maximized: bool,
}

impl Default for WindowState {
    /// Returns the default initial window geometry matching `tauri.conf.json`.
    fn default() -> Self {
        Self {
            width: DEFAULT_WINDOW_WIDTH,
            height: DEFAULT_WINDOW_HEIGHT,
            x: None,
            y: None,
            maximized: false,
        }
    }
}

/// Rectangular bounds `(x, y, width, height)` in physical pixels representing an attached monitor.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct MonitorRect {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

/// Returns the persisted window-state filename (`window-state-dev.json` in debug builds, `window-state.json` in release).
pub fn window_state_file_name() -> &'static str {
    if cfg!(debug_assertions) {
        "window-state-dev.json"
    } else {
        "window-state.json"
    }
}

/// Resolves the full path to the window-state JSON file inside `app_data_dir`.
pub fn window_state_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join(window_state_file_name())
}

/// Loads the previously persisted `WindowState` from `app_data_dir`, returning `None` if absent or unreadable.
pub fn load_window_state(app_data_dir: &Path) -> Option<WindowState> {
    let raw = fs::read_to_string(window_state_path(app_data_dir)).ok()?;
    serde_json::from_str::<WindowState>(&raw).ok()
}

/// Saves `state` to `app_data_dir` with owner-only permissions (`0600` on Unix).
pub fn save_window_state(app_data_dir: &Path, state: &WindowState) -> Result<(), String> {
    fs::create_dir_all(app_data_dir)
        .map_err(|e| format!("Failed to create app data dir for window state: {e}"))?;
    let path = window_state_path(app_data_dir);
    let payload = serde_json::to_string_pretty(state)
        .map_err(|e| format!("Failed to serialize window state: {e}"))?;
    fs::write(&path, payload).map_err(|e| format!("Failed to write window state: {e}"))?;
    restrict_permissions(&path, false);
    Ok(())
}

/// Clamps window dimensions to minimum bounds and clears `(x, y)` if the saved position is off-screen.
pub fn sanitize_window_state(
    mut state: WindowState,
    min_width: u32,
    min_height: u32,
    monitors: &[MonitorRect],
) -> WindowState {
    state.width = state.width.max(min_width);
    state.height = state.height.max(min_height);

    if let (Some(x), Some(y)) = (state.x, state.y) {
        if !monitors.is_empty() {
            // Require at least a 64x48 top-left region of the window to overlap an active monitor.
            let probe_w = 64i64;
            let probe_h = 48i64;
            let wx = x as i64;
            let wy = y as i64;
            let visible = monitors.iter().any(|m| {
                let mx = m.x as i64;
                let my = m.y as i64;
                let mx2 = mx + m.width as i64;
                let my2 = my + m.height as i64;
                wx < mx2 - probe_w && (wx + state.width as i64) > mx + probe_w
                    && wy >= my - 16 && wy < my2 - probe_h
            });
            if !visible {
                state.x = None;
                state.y = None;
            }
        }
    } else {
        state.x = None;
        state.y = None;
    }

    state
}

/// Restores saved geometry on `window` and attaches listeners to persist changes cleanly on close.
pub fn attach_window_state(window: &WebviewWindow, app_data_dir: PathBuf) {
    let monitors: Vec<MonitorRect> = window
        .available_monitors()
        .unwrap_or_default()
        .into_iter()
        .map(|m| {
            let pos = m.position();
            let size = m.size();
            MonitorRect { x: pos.x, y: pos.y, width: size.width, height: size.height }
        })
        .collect();

    let initial = load_window_state(&app_data_dir)
        .map(|s| sanitize_window_state(s, MIN_WINDOW_WIDTH, MIN_WINDOW_HEIGHT, &monitors));

    if let Some(ref saved) = initial {
        let _ = window.set_size(PhysicalSize::new(saved.width, saved.height));
        if let (Some(x), Some(y)) = (saved.x, saved.y) {
            let _ = window.set_position(PhysicalPosition::new(x, y));
        } else {
            let _ = window.center();
        }
        if saved.maximized {
            let _ = window.maximize();
        }
    }

    let tracked = Arc::new(Mutex::new(initial.unwrap_or_default()));
    let win_handle = window.clone();
    let tracked_for_events = tracked.clone();

    window.on_window_event(move |event| match event {
        WindowEvent::Resized(size) => {
            if size.width == 0 || size.height == 0 {
                return;
            }
            let is_minimized = win_handle.is_minimized().unwrap_or(false);
            let is_fullscreen = win_handle.is_fullscreen().unwrap_or(false);
            if is_minimized || is_fullscreen {
                return;
            }
            let is_maximized = win_handle.is_maximized().unwrap_or(false);
            if let Ok(mut guard) = tracked_for_events.lock() {
                guard.maximized = is_maximized;
                if !is_maximized {
                    guard.width = size.width.max(MIN_WINDOW_WIDTH);
                    guard.height = size.height.max(MIN_WINDOW_HEIGHT);
                }
            }
        }
        WindowEvent::Moved(pos) => {
            let is_minimized = win_handle.is_minimized().unwrap_or(false);
            let is_maximized = win_handle.is_maximized().unwrap_or(false);
            let is_fullscreen = win_handle.is_fullscreen().unwrap_or(false);
            if is_minimized || is_maximized || is_fullscreen {
                return;
            }
            if let Ok(mut guard) = tracked_for_events.lock() {
                guard.x = Some(pos.x);
                guard.y = Some(pos.y);
            }
        }
        WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed => {
            if let Ok(guard) = tracked_for_events.lock() {
                if let Err(e) = save_window_state(&app_data_dir, &guard) {
                    eprintln!("[TireqX] {e}");
                }
            }
        }
        _ => {}
    });
}
