import Vue from 'vue'
import VueI18n from 'vue-i18n'
// default language
import enUSLang from './lang/en-US'
import zhCNLang from './lang/zh-CN'

Vue.use(VueI18n)

const messages = {
  'en-US': {
    ...enUSLang
  },
  'zh-CN': {
    ...zhCNLang
  }
}
export const supportedLanguages = ['zh-CN', 'en-US']
export const defaultLang = 'zh-CN'
export const languageStorageKey = 'luban-h5-language'

function normalizeLang (lang) {
  return supportedLanguages.includes(lang) ? lang : defaultLang
}

export function getInitialLanguage () {
  if (typeof window === 'undefined') return defaultLang
  try {
    const params = new URLSearchParams(window.location.search)
    const queryLang = params.get('lang') || params.get('language')
    if (supportedLanguages.includes(queryLang)) return queryLang
    const savedLang = window.localStorage.getItem(languageStorageKey)
    return normalizeLang(savedLang)
  } catch (error) {
    return defaultLang
  }
}

const initialLanguage = getInitialLanguage()

const i18n = new VueI18n({
  locale: initialLanguage,
  fallbackLocale: defaultLang,
  messages
})

export default i18n

const loadedLanguages = Object.keys(messages)

function setI18nLanguage (lang) {
  const nextLang = normalizeLang(lang)
  i18n.locale = nextLang
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('lang', nextLang)
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(languageStorageKey, nextLang)
    } catch (error) {
      // Ignore storage errors (private mode / disabled storage)
    }
  }
  return nextLang
}

setI18nLanguage(initialLanguage)

export function loadLanguageAsync (lang = defaultLang) {
  const nextLang = normalizeLang(lang)
  return new Promise(resolve => {
    if (i18n.locale !== nextLang) {
      if (!loadedLanguages.includes(nextLang)) {
        return import(/* webpackChunkName: "lang-[request]" */ `./lang/${nextLang}`).then(msg => {
          i18n.setLocaleMessage(nextLang, msg.default)
          loadedLanguages.push(nextLang)
          return setI18nLanguage(nextLang)
        })
      }
      return resolve(setI18nLanguage(nextLang))
    }
    return resolve(nextLang)
  })
}
