import PropTypes from '@luban-h5/plugin-common-props'

import placeholderImg from './lbp-picture-placeholder.png' // issue #34
export default {
  name: 'lbp-picture',
  render () {
    return <img src={this.imgSrc || placeholderImg} style={{ objectFit: this.fillType }} alt="" srcset="" width="100%" draggable={false} />
  },
  props: {
    imgSrc: PropTypes.image(),
    fillType: {
      type: String,
      default: 'contain',
      editor: {
        type: 'a-select',
        label: '填充方式',
        props: {
          options: [
            { label: 'contain 短边缩放', value: 'contain' },
            { label: 'cover 长边缩放', value: 'cover' },
            { label: 'fill 拉伸', value: 'fill' },
            { label: 'none 原始', value: 'none' },
            { label: 'scale-down 弹性缩放', value: 'scale-down' }
          ]
        }
      }
    }
  },
  data: () => ({
    placeholderImg
  }),
  // fix #162 #164: 图片地址变化后读取原始宽高并通知画布重新计算高度，
  // 避免换图后沿用旧尺寸导致图片比例失真。
  watch: {
    imgSrc (src) {
      if (!src) return
      const image = new Image()
      image.onload = () => {
        if (!image.naturalWidth || !image.naturalHeight) return
        this.$emit('image-loaded', {
          width: image.naturalWidth,
          height: image.naturalHeight
        })
      }
      image.src = src
    }
  }
}
