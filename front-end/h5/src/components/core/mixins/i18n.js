import { mapState, mapActions } from 'vuex'

export default {
  computed: {
    ...mapState({
      storeLang: state => state.i18n.lang
    }),
    currentLang () {
      return (this.$i18n && this.$i18n.locale) || this.storeLang
    }
  },
  methods: {
    ...mapActions('i18n', ['SetLang']),
    setLang (lang) {
      this.SetLang(lang)
    }
  }
}
