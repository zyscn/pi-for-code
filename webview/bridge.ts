import type { HostMessage, WebviewMessage } from '../src/protocol';
declare global { interface Window { piRemote?: boolean; acquireVsCodeApi: () => { postMessage(message: unknown): void; getState(): any; setState(state: unknown): void } } }
const api = window.acquireVsCodeApi();
export const isRemote = !!window.piRemote;
const themeProperties = ['--vscode-sideBar-background', '--vscode-foreground', '--vscode-descriptionForeground', '--vscode-widget-border', '--vscode-input-background', '--vscode-list-hoverBackground', '--vscode-focusBorder', '--vscode-gitDecoration-addedResourceForeground', '--vscode-errorForeground', '--vscode-font-family', '--vscode-font-size', '--vscode-editor-font-family', '--vscode-editorWidget-background', '--vscode-editorHoverWidget-background', '--vscode-menu-background', '--vscode-menu-foreground', '--vscode-textCodeBlock-background', '--vscode-textLink-foreground', '--vscode-debugTokenExpression-name', '--vscode-debugTokenExpression-string', '--vscode-debugTokenExpression-number', '--vscode-debugTokenExpression-type', '--vscode-symbolIcon-classForeground', '--vscode-contrastBorder', '--accent', '--accent-strong'];
function publishTheme() {
  if (isRemote) return;
  const style = getComputedStyle(document.body);
  const variables = Object.fromEntries(themeProperties.map(name => [name, style.getPropertyValue(name).trim()]).filter(([, value]) => value));
  api.postMessage({ type: 'theme', theme: { className: document.body.className.split(' ').find(name => /^vscode-(dark|light|high-contrast|high-contrast-light)$/.test(name)) ?? 'vscode-dark', variables } });
}
export const post = (message: WebviewMessage) => { if (message.type === 'ready') publishTheme(); api.postMessage(message); };
if (!isRemote) { let timer: ReturnType<typeof setTimeout>; const observer = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(publishTheme, 100); }); observer.observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] }); observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] }); }
export const savedDraft = (): string => api.getState()?.draft ?? '';
export const saveDraft = (draft: string) => api.setState({ ...api.getState(), draft });
export const onHost = (listener: (message: HostMessage) => void) => {
  const handler = (event: MessageEvent<HostMessage>) => listener(event.data);
  window.addEventListener('message', handler); return () => window.removeEventListener('message', handler);
};
