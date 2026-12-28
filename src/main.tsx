import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {AdvertisingLanding} from './components/AdvertisingLanding.tsx';
import './index.css';
import './visual-upgrade.css';

const isAdvertisingRoute = window.location.pathname.replace(/\/$/, '') === '/advertise';
createRoot(document.getElementById('root')!).render(isAdvertisingRoute ? <AdvertisingLanding /> : <App />);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/service-worker.js'));
}
