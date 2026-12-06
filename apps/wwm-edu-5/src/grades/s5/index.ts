import type { GradePack } from '../types';
import { MATH_GENERATORS } from './math';

export const STANDARD_5: GradePack = {
  id: 's5',
  apiGrade: '5',
  storageKey: 'wwm-edu-5:v1',
  label: { en: 'Standard 5', zh: '五年级' },
  tagline: { en: 'Standard 5 daily practice', zh: '五年级每日练习' },
  termLabels: [
    { en: 'Numbers and operations', zh: '数与运算' },
    { en: 'Measures, space and data', zh: '度量、空间与数据' },
  ],
  mathGenerators: MATH_GENERATORS,
  bankTopics: {
    english: [
      { id: 'grammar', name: { en: 'Grammar', zh: '语法' }, icon: 'book-text' },
      { id: 'vocabulary', name: { en: 'Vocabulary', zh: '词汇' }, icon: 'languages' },
      { id: 'sentences', name: { en: 'Sentences', zh: '句子' }, icon: 'pen' },
      { id: 'comprehension', name: { en: 'Comprehension', zh: '阅读理解' }, icon: 'book' },
    ],
    chinese: [
      { id: 'chinese-vocabulary', name: { en: 'Chinese words', zh: '字词运用' }, icon: 'languages' },
      { id: 'chinese-sentences', name: { en: 'Chinese sentences', zh: '句子与标点' }, icon: 'pen' },
      { id: 'chinese-comprehension', name: { en: 'Chinese reading', zh: '阅读理解' }, icon: 'book' },
      { id: 'chinese-writing', name: { en: 'Writing foundations', zh: '习作基础' }, icon: 'clipboard' },
    ],
  },
  assessmentTopics: {
    english: ['grammar', 'vocabulary', 'sentences', 'comprehension'],
    chinese: ['chinese-vocabulary', 'chinese-sentences', 'chinese-comprehension', 'chinese-writing'],
  },
  studios: [
    { id: 'math-reasoning-studio', subject: 'math', icon: 'brain', name: { en: 'Maths reasoning', zh: '数学思考' }, term: 2, markedTopic: 'mixed' },
    { id: 'english-writing-studio', subject: 'english', icon: 'pen', name: { en: 'English writing', zh: '英语写作' }, markedTopic: 'sentences' },
    { id: 'chinese-writing-studio', subject: 'chinese', icon: 'pen', name: { en: 'Chinese writing', zh: '华文写作' }, markedTopic: 'chinese-writing' },
  ],
  loadBank: async (subject) => (subject === 'english'
    ? await import('./content/english/index')
    : await import('./content/chinese/index')).default,
  loadDrafts: async () => (await import('./content/constructed/drafts')).default,
};
