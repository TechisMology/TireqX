use std::path::PathBuf;
use std::{env, fs};
use tireqx_lib::db::next_id;
use tireqx_lib::window_state::{
    load_window_state, sanitize_window_state, save_window_state, window_state_file_name,
    window_state_path, MonitorRect, WindowState, MIN_WINDOW_HEIGHT, MIN_WINDOW_WIDTH,
};

/// Returns a unique temporary directory path for one window-state test.
fn temp_dir(topic: &str) -> PathBuf {
    env::temp_dir().join(format!("tireqx-winstate-{topic}-{}", next_id("t")))
}

/// Ensures debug builds store window state separately from production builds.
#[test]
fn window_state_uses_dev_filename_in_debug_builds() {
    assert_eq!(window_state_file_name(), "window-state-dev.json");
}

/// Ensures saving and loading `WindowState` roundtrips cleanly and enforces owner-only permissions on Unix.
#[test]
fn window_state_save_and_load_roundtrip() {
    let dir = temp_dir("roundtrip");
    assert_eq!(load_window_state(&dir), None);

    let state = WindowState {
        width: 1440,
        height: 900,
        x: Some(120),
        y: Some(80),
        maximized: true,
    };
    save_window_state(&dir, &state).unwrap();
    assert_eq!(load_window_state(&dir), Some(state));

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mode = fs::metadata(window_state_path(&dir)).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode, 0o600);
    }

    let _ = fs::remove_dir_all(&dir);
}

/// Ensures `sanitize_window_state` clamps below-minimum sizes and resets off-screen coordinates.
#[test]
fn window_state_sanitize_clamps_size_and_resets_offscreen_position() {
    let monitors = [MonitorRect { x: 0, y: 0, width: 1920, height: 1080 }];

    // Valid on-screen position with undersized dimensions
    let clamped = sanitize_window_state(
        WindowState { width: 400, height: 300, x: Some(100), y: Some(60), maximized: false },
        MIN_WINDOW_WIDTH,
        MIN_WINDOW_HEIGHT,
        &monitors,
    );
    assert_eq!(clamped.width, MIN_WINDOW_WIDTH);
    assert_eq!(clamped.height, MIN_WINDOW_HEIGHT);
    assert_eq!(clamped.x, Some(100));
    assert_eq!(clamped.y, Some(60));

    // Disconnected secondary monitor (off-screen to the right) -> position cleared so window centers
    let offscreen = sanitize_window_state(
        WindowState { width: 1280, height: 820, x: Some(2400), y: Some(100), maximized: false },
        MIN_WINDOW_WIDTH,
        MIN_WINDOW_HEIGHT,
        &monitors,
    );
    assert_eq!(offscreen.x, None);
    assert_eq!(offscreen.y, None);
    assert_eq!(offscreen.width, 1280);
    assert_eq!(offscreen.height, 820);
}
