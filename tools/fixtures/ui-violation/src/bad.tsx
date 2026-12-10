// Deliberate canary: a UI package must use design tokens and the i18n layer.
export function BadScreen(): unknown {
  return (
    <div style={{ color: "#ff0000" }} title="Raw user-facing title">
      Hello student
    </div>
  );
}
