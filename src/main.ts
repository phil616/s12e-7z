import { createApp } from 'vue'
import App from './App.vue'
import 'element-plus/theme-chalk/dark/css-vars.css'
import 'element-plus/es/components/message/style/css'
import './styles.css'

document.documentElement.classList.add('dark')

createApp(App).mount('#app')
