import { createRoot } from 'react-dom/client';
import CashFlowMobileApp from './modules/cash-flow-mobile/CashFlowMobileApp';
import './mobile-entry.css';

createRoot(document.getElementById('root')!).render(<CashFlowMobileApp standalone />);
