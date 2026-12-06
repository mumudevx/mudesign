import { ref } from 'vue';

const isDark = ref(typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));

export function useTheme() {
  function setDark(value: boolean) {
    isDark.value = value;
    document.documentElement.classList.toggle('dark', value);
    localStorage.setItem('theme', value ? 'dark' : 'light');
  }
  return { isDark, setDark, toggle: () => setDark(!isDark.value) };
}
