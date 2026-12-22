export default function Root() {
  window.location.replace(window.location.hash === '#app' ? '/workspace.html' : '/landing.html')
  return null
}