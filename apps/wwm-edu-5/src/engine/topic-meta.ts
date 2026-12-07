import type { Bilingual, IconName, Subject } from './types';
import { MATH_GENERATORS } from './math';
import { CHINESE_TOPICS, ENGLISH_TOPICS, isChineseTopic, isEnglishTopic } from './english';
import { CHINESE_MIXED_TOPIC_ID, dailySubject, isDailyTopic, ENGLISH_MIXED_TOPIC_ID, isMixedTopic, REVIEW_TOPIC_ID } from './session';
import { UI_STRINGS } from './i18n';
import { CONSTRUCTED_TOPICS } from './constructed';

export function topicDetails(topicId: string): { icon: IconName; name: Bilingual } {
  if (isDailyTopic(topicId)) return { icon: 'calendar', name: UI_STRINGS.dailyChallenge };
  if (isMixedTopic(topicId)) return { icon: 'shuffle', name: UI_STRINGS.mixedPractice };
  if (topicId === REVIEW_TOPIC_ID) return { icon: 'brain', name: UI_STRINGS.weakAreaPractice };
  const constructed = CONSTRUCTED_TOPICS.find((topic) => topic.id === topicId);
  if (constructed) return { icon: constructed.icon, name: constructed.name };
  const math = MATH_GENERATORS.find((generator) => generator.meta.id === topicId)?.meta;
  if (math) return { icon: math.icon, name: math.name };
  const language = [...ENGLISH_TOPICS, ...CHINESE_TOPICS].find((topic) => topic.id === topicId);
  if (language) return { icon: language.icon, name: language.name };
  return { icon: 'pen', name: UI_STRINGS.practiceByTopic };
}

/** Which exercise book a topic belongs to, so a question can sit on that book's paper. */
export function topicSubject(topicId: string): Subject {
  const studio = CONSTRUCTED_TOPICS.find((topic) => topic.id === topicId);
  if (studio) return studio.subject;
  const daily = dailySubject(topicId);
  if (daily) return daily;
  if (isChineseTopic(topicId) || topicId === CHINESE_MIXED_TOPIC_ID) return 'chinese';
  if (isEnglishTopic(topicId) || topicId === ENGLISH_MIXED_TOPIC_ID) return 'english';
  return 'math';
}
