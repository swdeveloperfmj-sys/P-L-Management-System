/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: { extend: { colors: { ink: '#10213d', navy: '#142847', brand: '#2563eb', cloud: '#f5f7fb' }, boxShadow: { panel: '0 2px 10px rgba(16,33,61,.045)' } } },
  plugins: []
};
