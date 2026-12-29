import './styles/main.css';
import { GameController } from './game/GameController';

const canvas = document.getElementById('game-canvas');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Missing #game-canvas element');
}

const controller = new GameController(canvas);
window.addEventListener('beforeunload', () => controller.dispose());
