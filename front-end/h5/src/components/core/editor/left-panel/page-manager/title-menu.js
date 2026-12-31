export default {
  // feat #84: 接收页面索引和总数，用于禁用首/尾页的非法移动。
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
    // feat #84: 新增上移/下移菜单项，首尾页通过 disabled 防止越界。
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
