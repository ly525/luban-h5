import { getInitialLanguage, loadLanguageAsync } from '@/locales'

const i18n = {
  namespaced: true,
  state: {
    lang: getInitialLanguage()
  },
  mutations: {
    SET_LANG: (state, lang) => {
      state.lang = lang
    }
  },
  actions: {
    // 设置界面语言
    SetLang ({ commit }, lang) {
      commit('SET_LANG', lang)
      return loadLanguageAsync(lang)
    }
  }
}

export default i18n
