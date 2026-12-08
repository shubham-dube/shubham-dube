import { createRoot } from 'react-dom/client';
import { RequestHome } from '@/components/request/RequestHome';

document.documentElement.classList.add('js');
createRoot(document.getElementById('root')!).render(<RequestHome standalone />);
