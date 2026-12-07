/** Keep example-format instructions out of topic retrieval; original question still goes to the model. */
export function expandedSearchQuery(question: string): string {
  const explanation = question.match(/^(?:hãy\s+)?(?:giải thích|explain)\s+(.+?)\s+(?:và\s+cho\s+ví\s+dụ|and\s+(?:give|show)\s+(?:an?\s+)?example)(?:\s|$)/iu);
  if (explanation?.[1]?.trim()) return explanation[1].trim();
  const example = question.match(/^(?:hãy\s+)?(?:cho\s+(?:một\s+)?ví\s+dụ\s+(?:về\s+)?|(?:give|show)\s+(?:me\s+)?(?:an?\s+)?example\s+of\s+)(.+?)(?:\s+(?:bằng|using|in)\s+(?:C#|Java|Python|JavaScript|TypeScript)(?=\s|[.!?]|$)|[.!?]*$)/iu);
  return example?.[1]?.trim() || question;
}
