import { createElement } from 'lucide'
import './rig.css'

const $ = (s) => document.querySelector(s)
const icon = (type, size = 16) =>
  createElement(type, { width: size, height: size, 'stroke-width': 1.9, 'aria-hidden': 'true' })
const mark = (button, value) => button.setAttribute('aria-pressed', String(value))
const options = (name, items) =>
  '<div class="rig-options" role="group" aria-label="' +
  name +
  '">' +
  items.map((item) => '<button data-value="' + item + '">' + item + '</button>').join('') +
  '</div>'
const toggle = (id, label) =>
  '<button class="rig-toggle" id="' + id + '" role="switch">' + label + '<span></span></button>'
const range = (id, label, min, max, step = 1) =>
  '<label class="rig-range" for="' +
  id +
  '">' +
  label +
  '<input id="' +
  id +
  '" type="range" min="' +
  min +
  '" max="' +
  max +
  '" step="' +
  step +
  '"/><output for="' +
  id +
  '"></output></label>'

export { $, icon, mark, options, toggle, range }
