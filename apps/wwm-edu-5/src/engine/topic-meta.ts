import type { Bilingual, IconName, Subject } from './types';
import { MATH_GENERATORS } from './math';
import { CHINESE_TOPICS, ENGLISH_TOPICS, isChineseTopic, isEnglishTopic } from './english';
import { DAILY_TOPIC_ID, MIXED_TOPIC_ID, REVIEW_TOPIC_ID } from './session';
import { UI_STRINGS } from './i18n';
import { CONSTRUCTED_TOPICS } from './constructed';

export function topicDetails(topicId: string): { icon: IconName; name: Bilingual } {
  if (topicId === DAILY_TOPIC_ID) return { icon: 'calendar', name: UI_STRINGS.dailyChallenge };
  if (topicId === MIXED_TOPIC_ID) return { icon: 'shuffle', name: UI_STRINGS.mixedPractice };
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
  if (isChineseTopic(topicId)) return 'chinese';
  if (isEnglishTopic(topicId)) return 'english';
  return 'math';
}
