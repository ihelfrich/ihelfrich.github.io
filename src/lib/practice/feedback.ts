export interface PracticeFeedback {
  correct: boolean; answer: string; explanation?: string; workedSolution?: string[];
  selectedRationale?: string; parts?: { id: string; label?: string; earned: number; possible: number; explanation: string }[];
}
export function renderPracticeFeedback(container: HTMLElement, feedback: PracticeFeedback) {
  const doc = container.ownerDocument;
  const element = (tag: string, text: string) => {
    const node = doc.createElement(tag);
    node.textContent = text;
    return node;
  };
  container.replaceChildren(element('h3', feedback.correct ? 'Correct' : 'Review this answer'),
    element('p', 'Answer: ' + feedback.answer),
    element('p', feedback.explanation || 'A worked explanation is missing for this question.'));
  if (feedback.selectedRationale) container.append(element('p', feedback.selectedRationale));
  if (feedback.workedSolution?.length) {
    const disclosure = doc.createElement('details');
    disclosure.append(element('summary', 'Work through the calculation'));
    const steps = doc.createElement('ol');
    for (const step of feedback.workedSolution) steps.append(element('li', step));
    disclosure.append(steps);
    container.append(disclosure);
  }
  for (const part of feedback.parts ?? []) {
    container.append(element('p', (part.label ?? part.id) + ': ' + part.earned + '/' + part.possible + ' points. ' + part.explanation));
  }
}
