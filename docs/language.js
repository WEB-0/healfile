// The page has all texts in English and Korean, and <html lang> decides which ones show. This runs before it is drawn.
const asked = new URLSearchParams(location.search).get('lang') ?? navigator.language
document.documentElement.lang = asked.toLowerCase().startsWith('ko') ? 'ko' : 'en'
