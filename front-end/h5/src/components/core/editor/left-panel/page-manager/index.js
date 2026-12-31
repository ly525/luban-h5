import { mapState, mapActions } from 'vuex'
import PageTitleEditor from './title-editor'
import PageTitleMenu from './title-menu'
import PageTitleText from './title-text'

export default {
  data: () => ({
    hoverIndex: -1 // 显示编辑按钮
  }),
  computed: {
    ...mapState('editor', {
      editingPage: state => state.editingPage,
      editingElement: state => state.editingElement,
      elements: state => state.editingPage.elements,
      pages: state => state.work.pages,
      work: state => state.work
    })
  },
  methods: {
    ...mapActions('editor', [
      'elementManager',
      'pageManager',
      'saveWork',
      'setEditingPage'
    ]),
    // feat #84: 页面菜单增加上移/下移，将菜单 key 转成 pageManager 的 move 操作。
    onSelectMenuItem (menuKey, pageIndex) {
      if (menuKey === 'moveUp') {
        this.pageManager({ type: 'move', value: { from: pageIndex, to: pageIndex - 1 } })
      } else if (menuKey === 'moveDown') {
        this.pageManager({ type: 'move', value: { from: pageIndex, to: pageIndex + 1 } })
      } else {
        this.pageManager({ type: menuKey })
      }
    },
    onEditTitle ({ pageIndex, newTitle }) {
      this.pageManager({ type: 'editTitle', value: { pageIndex, newTitle } })
      this.saveWork({ isSaveCover: false })
    },
    onSelectPage (pageIndex) { this.setEditingPage(pageIndex) },
    onLeave () {
      this.hoverIndex = -1
    }
  },
  render (h) {
    const addPageText = this.$t('editor.pageManager.action.add')
    return (
      <div class="page-manager-panel">
        {
          this.pages.map((page, index) => (
            <span
              class={[
                'cursor-pointer',
                'page-manager-panel__item',
                page.uuid === this.editingPage.uuid && 'active'
              ]}
              onClick={() => this.onSelectPage(index)}
              // https://github.com/vuetifyjs/vuetify/blob/master/packages/vuetify/src/components/VHover/VHover.ts
              onMouseenter={() => { this.hoverIndex = index }}
            >
              <PageTitleText page={page} pageIndex={index} />
              <span>
                {
                  this.hoverIndex === index &&
                  <PageTitleEditor
                    page={page}
                    pageIndex={index}
                    onEditTitle={this.onEditTitle}
                  />
                }
                <PageTitleMenu
                  pageIndex={index}
                  pageCount={this.pages.length}
                  onSelectMenuItem={menuKey => this.onSelectMenuItem(menuKey, index)}
                />
              </span>
            </span>
          ))
        }
        <a-button
          icon="plus"
          type="dashed"
          class="footer-actions"
          onClick={() => this.onSelectMenuItem('add') }
        >{addPageText}</a-button>
      </div>
    )
  }
}
