import { mapState, mapActions } from 'vuex'
import Shape from 'core/support/shape'
import ContextMenu from 'core/support/contexmenu'

export default {
  props: ['elements', 'handleClickElementProp', 'handleClickCanvasProp'],
  data: () => ({
    vLines: [],
    hLines: [],
    contextmenuPos: []
  }),
  computed: {
    ...mapState('editor', ['editingElement', 'work'])
  },
  methods: {
    ...mapActions('editor', [
      'setEditingElement',
      'setElementPosition',
      'setElementShape',
      'recordElementRect',
      'elementManager',
      'updateWork'
    ]),
    // generate vertical line
    drawVLine (newLeft) {
      this.vLines = [{ left: newLeft }]
    },
    clearVLine () {
      this.vLines = []
    },
    // generate horizontal line
    drawHLine (newTop) {
      this.hLines = [{ top: newTop }]
    },
    clearHLine () {
      this.hLines = []
    },
    // 传入拖动点的位置,不传默认为 undefined,视为拖动组件本身
    calcVHLine (point) {
      const isPointMove = Boolean(point)
      const uuid = this.editingElement.uuid
      const referElements = this.elements.filter(e => e.uuid !== uuid && e.name !== 'lbp-background')
      let referElementsXCoords = []
      let referElementsYCoords = []
      let hasT = /t/.test(point)
      let hasB = /b/.test(point)
      let hasL = /l/.test(point)
      let hasR = /r/.test(point)
      referElements.forEach(e => {
        const width = e.commonStyle.width
        const left = e.commonStyle.left
        const height = e.commonStyle.height
        const top = e.commonStyle.top

        referElementsXCoords = [
          ...referElementsXCoords,
          left,
          left + (width / 2),
          left + width
        ]
        referElementsYCoords = [
          ...referElementsYCoords,
          top,
          top + (height / 2),
          top + height
        ]
      })

      // e代表 editingElement
      const commonStyle = this.editingElement.commonStyle
      const eleft = this.editingElement.commonStyle.left
      const etop = this.editingElement.commonStyle.top
      const ewidth = this.editingElement.commonStyle.width
      const eheight = this.editingElement.commonStyle.height
      const exCoords = [eleft + ewidth, eleft + (ewidth / 2), eleft]
      const eyCoords = [etop + eheight, etop + (eheight / 2), etop]
      let hasVLine = false
      let hasHLine = false
      exCoords.forEach(eX => {
        referElementsXCoords.forEach(referX => {
          let offset = referX - eX
          if (Math.abs(offset) <= 5) {
            if (isPointMove) {
              // issue #360
               if (hasL) {
                 this.setElementPosition({ width: commonStyle.width - offset, left: eleft + offset })
               } else if (hasR) {
                 this.setElementPosition({ width: commonStyle.width + offset })
               }
            } else {
              this.setElementPosition({ left: eleft + offset })
            }
            this.drawVLine(referX)
            hasVLine = true
          }
        })
      })
      eyCoords.forEach(eY => {
        referElementsYCoords.forEach(referY => {
          let offset = referY - eY
          if (Math.abs(offset) <= 5) {
            if (isPointMove) {
              // issue #360
              if (hasT) {
               this.setElementPosition({ height: eheight - offset, top: offset + commonStyle.top })
              } else if (hasB) {
               this.setElementPosition({ height: eheight + offset })
              }
            } else {
              this.setElementPosition({ top: etop + offset })
            }
            this.drawHLine(referY)
            hasHLine = true
          }
        })
      })
      if (!hasVLine) {
        this.clearVLine()
      }
      if (!hasHLine) {
        this.clearHLine()
      }
    },
    /**
     * fix #187: 将元素坐标限制在画布范围内，避免拖出画布后丢失或难以操作。
     * 宽高优先使用拖动中的实时尺寸，否则回退到元素当前样式尺寸。
     */
    getBoundedPosition (pos) {
      const canvasWidth = Number(this.work.width) || 0
      const canvasHeight = Number(this.work.height) || 0
      const elementWidth = Number(pos.width) || Number(this.editingElement.commonStyle.width) || 0
      const elementHeight = Number(pos.height) || Number(this.editingElement.commonStyle.height) || 0
      const maxLeft = Math.max(canvasWidth - elementWidth, 0)
      const maxTop = Math.max(canvasHeight - elementHeight, 0)
      return {
        ...pos,
        left: Math.min(Math.max(Number(pos.left) || 0, 0), maxLeft),
        top: Math.min(Math.max(Number(pos.top) || 0, 0), maxTop)
      }
    },
    /**
     * #!zh: 在元素移动过程中，计算和生成辅助线
     */
    handleElementMove (pos) {
      // fix #187: 移动过程中实时约束位置，避免元素被拖出画布。
      this.setElementPosition(this.getBoundedPosition(pos))
      this.calcVHLine()
    },
    handlePointMove (pos, point) {
      this.setElementPosition(pos)
      this.calcVHLine(point)
    },
    bindContextMenu (e) {
      // 优化右击菜单的显示，去除冗余的无效逻辑
      const { x, y } = this.$el.getBoundingClientRect()
      this.contextmenuPos = [e.clientX - x, e.clientY - y]
    },
    hideContextMenu () {
      this.contextmenuPos = []
    },
    handleClickCanvas (e) {
      if (!e.target.classList.contains('element-on-edit-canvas')) {
        this.setEditingElement()
      }
    },
    /**
     * 更新作品高度
     * @param {Number} height
     */
    updateWorkHeight (height) {
      this.updateWork({ height })
    },
    /**
     * TODO 封装 adjust editor scale 组件
     * scale: height/width
     * @param {MouseEvent} e
     */
    mousedownForAdjustLine (e) {
      let startY = e.clientY
      let startHeight = this.work.height

      const canvasOuterWrapper = document.querySelector('#canvas-outer-wrapper')

      let move = moveEvent => {
        // !#zh 移动的时候，不需要向后代元素传递事件，只需要单纯的移动就OK
        moveEvent.stopPropagation()
        moveEvent.preventDefault()

        let currY = moveEvent.clientY
        let currentHeight = currY - startY + startHeight
        this.updateWorkHeight(currentHeight)
        // 交互效果：滚动条同步滚动至底部
        canvasOuterWrapper && (canvasOuterWrapper.scrollTop = canvasOuterWrapper.scrollHeight)
      }

      let up = moveEvent => {
        document.removeEventListener('mousemove', move, true)
        document.removeEventListener('mouseup', up, true)
      }
      document.addEventListener('mousemove', move, true)
      document.addEventListener('mouseup', up, true)
    },
    /**
     * #!zh: renderCanvas 渲染中间画布
     * elements
     * @param {*} h
     * @param {*} elements
     * @returns
     */
    renderCanvas (h, elements) {
      return (
        <div
          style={{ height: '100%', position: 'relative' }}
          onClick={(e) => {
            this.hideContextMenu()
            this.handleClickCanvas(e)
          }}
          onContextmenu={e => {
            e.preventDefault()
            e.stopPropagation()
            // this.bindContextMenu(e)
          }}
        >
          {
            elements.map((element, index) => {
              if (element.name === 'lbp-background') {
                return h('lbp-background', {
                  props: element.getProps()
                })
              }
              const isEditingElement = this.editingElement && this.editingElement.uuid === element.uuid
              const data = {
                style: {
                  width: '100%',
                  height: '100%'
                },
                // 添加 class 的原因：与 handleClickCanvasProp 配合,
                // 当点击编辑画布上的其它区域（clickEvent.target.classList 不包含下面的 className）的时候，设置 editingElement=null
                class: 'element-on-edit-canvas',
                props: {
                  ...element.getProps(), // #6 #3,
                  editorMode: 'edit',
                  isEditingElement
                },
                // nativeOn: {
                //   contextmenu: e => {
                //     this.bindContextMenu(e)
                //   }
                // },
                on: {
                  // 高亮当前点击的元素
                  // click: () => this.setEditingElement(element)
                  input: ({ value, pluginName }) => {
                    if (pluginName === 'lbp-text') {
                      element.pluginProps.text = value
                    }
                  },
                  // fix #162 #164: 图片加载完成后按原始宽高比重算高度，
                  // 避免更换图片地址后沿用旧高度导致图片变形。
                  'image-loaded': ({ width, height }) => {
                    if (!width || !height) return
                    this.setElementShape({
                      height: Math.round(element.commonStyle.width * height / width)
                    })
                  }
                }
              }
              return (
                <Shape
                  onDelete={() => this.elementManager({ type: 'delete' }) }
                  style={element.getStyle({ position: 'absolute' })}
                  defaultPosition={element.commonStyle} // {top, left}
                  element={element}
                  active={this.editingElement === element}
                  handleMousedownProp={() => {
                    // 优化右键菜单的交互体验：
                    // 原来的交互为：鼠标一旦离开 contextmenu，即刻消失
                    // 带来的体验问题：有时候鼠标不小心滑到右键菜单外边，还没操作完，菜单消失了
                    // 改进：1. 鼠标离开，右键菜单不消失 2. 点击画布的时候，隐藏右键菜单（包含点击editingElement + 画布）
                    this.hideContextMenu()
                    // 在 shape 上面添加 mousedown，而非 plugin 本身添加 onClick 的原因：
                    // 在 mousedown 的时候，即可激活 editingElement(当前选中元素)
                    // 这样，就不用等到鼠标抬起的时候，也就是 plugin 的 onClick 生效的时候，才给选中的元素添加边框等选中效果
                    this.setEditingElement(element)
                  }}
                  // 矩形四周的点叫什么？暂时叫 Point 吧
                  // maka 用的 dot，易企秀用 circle，canva 暂时看不出来
                  // dot是指实实在在存在的“点”或者描述在一个实际平面上存在的“点”比如：桌布上的斑斑点点，就可以用dot来表示；再比如水里有个“黑点”，也可以用dot来表达。
                  // point是指抽象意义上的“点”，比如“AT THIS POINT“，就是说“在这点上”这个“点”并不真实存在
                  handlePointMoveProp={this.handlePointMove}
                  handleElementMoveProp={this.handleElementMove}
                  handleElementMouseUpProp={() => {
                    this.clearHLine()
                    this.clearVLine()
                    this.recordElementRect()
                  }}
                  handlePointMouseUpProp={() => {
                    this.clearHLine()
                    this.clearVLine()
                    this.recordElementRect()
                  }}
                  nativeOnContextmenu={e => {
                    this.bindContextMenu(e)
                  }}
                >
                  {h(element.uuid, data)}
                </Shape>
              )
            })
          }
          {
            this.vLines.map(line => (
              <div class="v-line" style={{ left: `${line.left}px` }}></div>
            ))
          }
          {
            this.hLines.map(line => (
              <div class="h-line" style={{ top: `${line.top}px` }}></div>
            ))
          }
          {
            this.contextmenuPos.length
              ? <ContextMenu
                style={{
                  left: this.contextmenuPos[0] + 'px',
                  top: this.contextmenuPos[1] + 'px',
                  userSelect: 'none',
                  position: 'absolute',
                  zIndex: 999
                }}
                onSelect={({ item, key, selectedKeys }) => {
                  this.elementManager({ type: key })
                  this.hideContextMenu()
                }}
                onHideMenu={this.hideContextMenu}
              /> : null
          }
          <div style={{
            position: 'absolute',
            top: `${this.work.height}px`,
            width: '100%'
          }}>
            <div class="adjust-line-wrapper adjust-line-wrapper-h">
              <div class="adjust-line adjust-line-h"></div>
              <div class="adjust-button" onMousedown={this.mousedownForAdjustLine}><div class="indicator"></div></div>
              <div class="adjust-tip">
                <a-input-number
                  size="small"
                  style="margin: 0 4px; width:60px;"
                  value={this.work.width}
                  onChange={width => { this.updateWork({ width }) }}
                  />
                <span>x</span>
                <a-input-number
                  size="small"
                  style="margin: 0 4px; width:60px;"
                  value={this.work.height}
                  onChange={height => { this.updateWork({ height }) }}
                />
                <span>px</span>
              </div>
            </div>
          </div>
        </div>
      )
    }
  },
  render (h) {
    return this.renderCanvas(h, this.elements)
  }
}
