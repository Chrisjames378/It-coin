import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {AdvertisingLanding} from './components/AdvertisingLanding.tsx';
import './index.css';

const isAdvertisingRoute = window.location.pathname.replace(/\/$/, '') === '/advertise';
createRoot(document.getElementById('root')!).render(isAdvertisingRoute ? <AdvertisingLanding /> : <App />);
