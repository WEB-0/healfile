// The page has all texts in English and Korean, and <html lang> decides which ones show. This runs before it is drawn.
function speak (language) {
  document.documentElement.lang = language
  document.title = language === 'ko' ? 'healfile: 망가져도 되살아나는 파일' : 'healfile: damage a file, get every byte back'
}
const asked = new URLSearchParams(location.search).get('lang') ?? navigator.language
speak(/^ko\b/i.test(asked) ? 'ko' : 'en')
