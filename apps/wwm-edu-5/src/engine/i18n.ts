import type { Bilingual, Lang } from './types';

export function t(bi: Bilingual, lang: Lang): string {
  return bi[lang];
}

/** For a one-off string that is only used in one place. */
export function tx(lang: Lang, en: string, zh: string): string {
  return lang === 'zh' ? zh : en;
}

const s = (en: string, zh: string): Bilingual => ({ en, zh });

/**
 * Interface copy. Sentence case throughout. An action keeps one name from the
 * button to the screen it leads to ("Hand in" leads to "Handed in").
 */
export const UI_STRINGS = {
  appTitle: s('WWM Edu', '智学乐园'),
  backToLab: s('Back to WWM Lab', '返回 WWM Lab'),
  switchLanguage: s('切换到中文', 'Switch to English'),
  soundOn: s('Turn sound on', '开启声音'),
  soundOff: s('Turn sound off', '关闭声音'),

  // Subjects and levels
  subject: s('Exercise books', '练习簿'),
  math: s('Maths', '数学'),
  englishSection: s('English', '英语'),
  chineseSection: s('Chinese', '华文'),
  difficulty: s('Level', '难度'),
  standard: s('Standard', '标准'),
  advanced: s('Advanced', '挑战'),

  // Desk
  nameLabel: s('Name', '姓名'),
  writeYourName: s('Write your name', '写上名字'),
  dailyChallenge: s("Today's page", '今日一页'),
  dailyHint: s('10 questions from this book. Each book has its own page today, the same for everyone.', '这本练习簿的 10 道题。每本练习簿今天各有一页，大家做同一页。'),
  start: s('Start', '开始'),
  doneToday: s('Done today', '今天已完成'),
  doAgain: s('Do it again', '再做一次'),
  contents: s('Contents', '目录'),
  topicsTicked: s('topics ticked', '个主题已打勾'),
  newTopic: s('Not started', '未开始'),
  bestStreak: s('Best run', '最佳连对'),
  moreInThisBook: s('Also in this book', '本册还有'),
  testPaper: s('Test paper', '测验卷'),
  testPaperHint: s('20 questions. Marked when you hand it in. Practice only, not an official paper.', '20 题，交卷后才批改。仅供练习，并非官方试卷。'),
  mixedPractice: s('Mixed practice', '综合练习'),
  practiceWeakAreas: s('Practise weak areas', '练习薄弱项目'),
  weakAreaPractice: s('Weak-area practice', '薄弱项目练习'),
  toPractise: s('to practise', '项待练习'),
  todayShort: s('Today: ', '今日：'),
  notDoneYet: s('to do', '未做'),
  rankingHowScored: s('Each book has its own page every day. A page gives up to 10 points, so a day can give up to 30.', '每本练习簿每天各有一页。每页最多 10 分，一天最多 30 分。'),
  notToScale: s('Not drawn to scale', '图不按比例'),
  practiceByTopic: s('Practice', '练习'),
  badges: s('Stickers', '贴纸'),
  leaderboard: s('Class ranking', '成绩榜'),

  // Doing a page
  leavePractice: s('Close the book', '合上练习簿'),
  questionOf: s('Question', '第'),
  inARow: s('in a row', '题连对'),
  answer: s('Answer', '答'),
  check: s('Check', '批改'),
  rubOut: s('Rub out', '擦掉'),
  correct: s('Correct', '答对了'),
  incorrect: s('Not quite', '还差一点'),
  correctAnswerWas: s('The answer is', '正确答案是'),
  next: s('Next question', '下一题'),
  finish: s('Hand in', '交作业'),
  yourAnswer: s('Your answer', '你的答案'),
  writeFirst: s('Write your answer first.', '先写下你的答案。'),
  revealExample: s('Show the example and checklist', '查看示例与检查表'),
  skipToExample: s('Skip and see the example', '先跳过，看看示例'),
  exampleResponse: s('Example (yours may be different)', '示例（你的答案可以不同）'),
  checkYourWork: s('Check your writing. Leave a box empty if you have not done it yet.', '对照检查自己的答案，没做到的可以不打勾。'),
  notScored: s('This is a self-check. It does not change your score.', '这是自我检查，不计分。'),
  completeSelfCheck: s('Finish self-check', '完成自我检查'),
  selfCheckDone: s('Self-check finished (not scored)', '自我检查已完成（不计分）'),

  // Results
  handedIn: s('Handed in', '已交作业'),
  yourScore: s('Score', '分数'),
  stampGreat: s('Excellent', '优'),
  stampGood: s('Good', '良'),
  stampOk: s('Keep going', '加油'),
  stampTry: s('Try again', '再试'),
  encourageGreat: s('Nearly every answer right. Tidy work.', '几乎全对，做得很仔细。'),
  encourageGood: s('Most answers right. Check the corrections below.', '大部分答对了，看看下面的订正。'),
  encourageOk: s('About half right. The corrections show what to practise.', '答对了一半左右，订正里有该练习的地方。'),
  encourageTryAgain: s('This page was hard. Read the corrections, then try another page.', '这一页有点难。先看订正，再做一页。'),
  reviewMistakes: s('Corrections', '订正'),
  reviewMistakesHint: s('Read what went wrong before you try again.', '先弄懂错在哪里，再试一次。'),
  whatYouWrote: s('What you wrote', '你写的内容'),
  whatYouWroteHint: s('Compare it with the example. Not scored and never uploaded.', '和示例比一比。不计分，也不会上传。'),
  skipped: s('(skipped)', '（已跳过）'),
  recommendedNext: s('Practise next', '接下来练习'),
  newBadgeUnlocked: s('New sticker', '获得新贴纸'),
  retrySameTopic: s('Do another page', '再做一页'),
  newTestPaper: s('New test paper', '再做一份测验卷'),
  backHome: s('Back to desk', '回到书桌'),
  stars: s('ticks', '个勾'),

  // Test paper
  leaveTest: s('Leave the test', '离开测验'),
  questions: s('Questions', '题目'),
  answered: s('answered', '已作答'),
  answersHidden: s('A pencil dot means answered. Nothing is marked until you hand in.', '铅笔点表示已作答。交卷前不会批改。'),
  enterAnswer: s('Write your answer', '写下答案'),
  previous: s('Previous', '上一题'),
  reviewAndSubmit: s('Check and hand in', '检查并交卷'),
  allAnswered: s('Every question is answered. Hand in now?', '全部题目已作答。现在交卷吗？'),
  keepChecking: s('Keep checking', '继续检查'),
  submitTest: s('Hand in test', '交卷'),
  leaveTestTitle: s('Leave this test?', '离开这份测验吗？'),
  leaveTestBody: s('Your answers on this paper will not be saved.', '这份测验卷的作答不会保存。'),
  keepWorking: s('Keep working', '继续作答'),

  // Loading
  loadingPractice: s('Opening the book…', '正在打开练习簿…'),
  loadingPracticeError: s('This page could not load. Check your connection and try again.', '这一页载入失败。请检查网络后再试。'),

  // Name label (account)
  profile: s('Name label', '姓名标签'),
  signIn: s('Save name', '保存名字'),
  signOut: s('Remove name from this device', '从这台设备移除名字'),
  nickname: s('Nickname', '昵称'),
  nicknamePlaceholder: s('StarKid', '星星小子'),
  pin: s('Secret number (4 to 6 digits)', '密码（4 至 6 位数字）'),
  nicknameHint: s('Use a nickname, not your real name.', '请用昵称，不要用真实姓名。'),
  pinHint: s('The same nickname and secret number bring your progress back on another device.', '在其他设备输入相同的昵称和密码，就能取回进度。'),
  signInSubtitle: s('New here? This makes your label. Used it before? Enter the same nickname and secret number.', '第一次使用会为你建立标签。用过的话，输入相同的昵称和密码。'),
  signedInAs: s('This book belongs to', '这本练习簿属于'),
  invalidNickname: s('Use 2 to 16 letters, digits or spaces for the nickname.', '昵称须为 2 至 16 个字母、数字或空格。'),
  invalidPin: s('Use 4 to 6 digits for the secret number.', '密码须为 4 至 6 位数字。'),
  close: s('Close', '关闭'),
  synced: s('Saved online', '已同步'),
  offline: s('Saved on this device only', '仅保存在这台设备'),

  // Class ranking
  thisWeek: s('This week', '本周'),
  rank: s('No.', '名次'),
  daysPlayed: s('Days', '天数'),
  points: s('Total', '总分'),
  leaderboardLoading: s('Fetching the ranking…', '正在读取成绩榜…'),
  leaderboardEmpty: s("Nobody is on the ranking yet. Finish today's page with a name label to be first.", '成绩榜上还没有人。写上姓名标签并完成今日一页，就能排第一。'),
  leaderboardOffline: s('The ranking needs an internet connection. Try again when you are online.', '成绩榜需要网络连接，请联网后再试。'),
  leaderboardSignInHint: s("Write a name label, then finish today's page to join the ranking.", '写上姓名标签，再完成今日一页，就能上榜。'),

  // Stickers
  badgesEarnedCount: s('sticker levels collected', '级贴纸已收集'),
  badgeShelfCount: s('stickers', '张贴纸'),
  badgeMax: s('Gold, complete', '金牌，已集满'),
  badgeLocked: s('Empty space', '空位'),
  badgeTierBronze: s('Bronze', '铜牌'),
  badgeTierSilver: s('Silver', '银牌'),
  badgeTierGold: s('Gold', '金牌'),
};
