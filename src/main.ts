import { mount } from 'svelte';
import App from './App.svelte';
import { updateStore } from './stores/update.svelte';
import './styles/tokens.css';
import './styles/base.css';

const target = document.getElementById('app');
if (!target) throw new Error('#app fehlt');

function showStartError(error: unknown): void {
  const message = document.createElement('p');
  message.className = 'start-error';
  message.setAttribute('role', 'alert');
  message.textContent = 'Einkauf konnte nicht gestartet werden. Bitte lade die Seite neu.';
  target!.replaceChildren(message);
  console.error(error);
}

let app: ReturnType<typeof mount> | undefined;
try {
  app = mount(App, { target });
} catch (error) {
  showStartError(error);
}

// Registered even if the UI failed, so a fixed version can still arrive.
updateStore.start();

export default app;
