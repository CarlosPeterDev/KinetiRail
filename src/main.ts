import { App } from './app/App';
import './styles/main.css';

const root = document.getElementById('app')!;
try {
  new App(root);
} catch (err) {
  console.error(err);
  root.textContent = 'KinetiRail needs WebGL. Please enable hardware acceleration or try a newer browser.';
  root.className = 'fatal';
}
