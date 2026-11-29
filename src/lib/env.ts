export function appVersion() {
  return process.env.BD_APP_VERSION ?? "0.0.0";
}

export function devToolsEnabled() {
  return process.env.BD_DEV_TOOLS === "1";
}
