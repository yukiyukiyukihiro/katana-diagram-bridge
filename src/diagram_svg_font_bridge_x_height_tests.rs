use super::{
    DiagramV8Runtime, INVALID_X_HEIGHT_REQUEST_SCRIPT, X_HEIGHT_MEASUREMENT_FAILURE_SCRIPT,
};

#[test]
fn real_v8_x_height_bridge_rejects_invalid_numeric_requests() -> Result<(), String> {
    let observed = DiagramV8Runtime::render(&[
        crate::markdown::diagram_js_runtime::DiagramRuntimeScript::borrowed(
            "bridge-invalid-x-height-request-table",
            INVALID_X_HEIGHT_REQUEST_SCRIPT,
        ),
    ])?;
    let expected = [
        "size-zero",
        "size-negative",
        "size-nan",
        "size-infinity",
        "size-min",
        "size-max",
        "weight-negative",
        "weight-zero",
        "weight-high",
        "weight-nan",
        "weight-infinity",
    ]
    .into_iter()
    .map(|name| format!("{name}:true"))
    .collect::<Vec<_>>()
    .join(",");
    assert_eq!(observed, expected);
    Ok(())
}

#[test]
fn real_v8_x_height_bridge_returns_bundled_font_metric() -> Result<(), String> {
    let script = r#"(() => {
        const value = globalThis.__katanaMeasureSvgFontXHeight('Noto Sans', 16, 400, false);
        return Number.isFinite(value) && value > 0;
    })()"#;
    let observed = DiagramV8Runtime::render(&[
        crate::markdown::diagram_js_runtime::DiagramRuntimeScript::borrowed(
            "bridge-valid-x-height",
            script,
        ),
    ])?;
    assert_eq!(observed, "true");
    Ok(())
}

#[path = "diagram_svg_font_metrics_bridge_tests.rs"]
mod svg_text_metrics_tests;

#[cfg(target_os = "macos")]
#[test]
fn real_v8_x_height_bridge_leaves_metric_undefined_for_symbol_font() -> Result<(), String> {
    let script = r#"(() => {
        const value = globalThis.__katanaMeasureSvgFontXHeight('Zapf Dingbats', 16, 400, false);
        return value === undefined;
    })()"#;
    let observed = DiagramV8Runtime::render(&[
        crate::markdown::diagram_js_runtime::DiagramRuntimeScript::borrowed(
            "bridge-optional-symbol-x-height",
            script,
        ),
    ])?;
    assert_eq!(observed, "true");
    Ok(())
}

#[test]
fn real_v8_x_height_bridge_rejects_missing_family_measurements() -> Result<(), String> {
    let observed = DiagramV8Runtime::render(&[
        crate::markdown::diagram_js_runtime::DiagramRuntimeScript::borrowed(
            "bridge-x-height-measurement-failure-table",
            X_HEIGHT_MEASUREMENT_FAILURE_SCRIPT,
        ),
    ])?;
    assert_eq!(
        observed,
        concat!(
            "missing-family:SVG font x-height measurement failed,",
            "empty-family:SVG font x-height measurement failed,",
            "omitted-family:SVG font x-height measurement failed"
        )
    );
    Ok(())
}
