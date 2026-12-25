import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import DotPreview from './DotPreview';
createRoot(document.getElementById('root')!).render(<StrictMode><DotPreview/></StrictMode>);
