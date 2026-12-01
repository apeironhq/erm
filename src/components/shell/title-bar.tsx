export function TitleBar() {
  return (
    <header
      className="drag-region flex h-10 shrink-0 items-center pl-5"
      style={{ paddingRight: "calc(100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw) + 12px)" }}
    >
      <span className="sr-only">BrinaDental ERM</span>
    </header>
  );
}
