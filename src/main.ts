import { mount } from 'svelte';
import './fonts';
import './app.css';
import App from './App.svelte';

// #app holds static text and book links for search engines (see index.html, scripts/build-seo.ts)
const target = document.getElementById('app')!;
target.replaceChildren();
const app = mount(App, { target });

export default app;
