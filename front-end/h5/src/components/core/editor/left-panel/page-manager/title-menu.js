export default {
  props: {
    pageIndex: {
      type: Number,
      default: 0
    },
    pageCount: {
      type: Number,
      default: 0
    }
  },
  render () {
    const addPageText = this.$t('editor.pageManager.action.add')
    const copyPageText = this.$t('editor.pageManager.action.copy')
    const deletePageText = this.$t('editor.pageManager.action.delete')
    const moveUpText = this.$t('editor.pageManager.action.moveUp')
    const moveDownText = this.$t('editor.pageManager.action.moveDown')
    return (
      <a-dropdown trigger={['hover']} placement='bottomCenter'>
        <a class="ant-dropdown-link" href="#" class="ml-2"><a-icon type="down" /></a>
        <a-menu slot="overlay" onClick={({ key }) => this.$emit('selectMenuItem', key)}>
          <a-menu-item key="add"><a-icon type="plus" />{addPageText}</a-menu-item>
          <a-menu-item key="copy"><a-icon type="copy" />{copyPageText}</a-menu-item>
          <a-menu-item key="moveUp" disabled={this.pageIndex === 0}><a-icon type="arrow-up" />{moveUpText}</a-menu-item>
          <a-menu-item key="moveDown" disabled={this.pageIndex === this.pageCount - 1}><a-icon type="arrow-down" />{moveDownText}</a-menu-item>
          <a-menu-item key="delete"><a-icon type="delete" />{deletePageText}</a-menu-item>
        </a-menu>
      </a-dropdown>
    )
  }
}
