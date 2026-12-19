import React from "react";

export default class ErrorBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <main role="alert"><h1>Finora could not load this page</h1>
      <button onClick={() => window.location.reload()}>Reload</button></main>;
    return this.props.children;
  }
}
