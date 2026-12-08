import { createRoot } from 'react-dom/client';
import { SiliconHome } from '@/components/silicon/SiliconHome';

document.documentElement.classList.add('js');
createRoot(document.getElementById('root')!).render(<SiliconHome standalone />);
