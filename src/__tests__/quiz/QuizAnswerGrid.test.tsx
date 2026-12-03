import React from 'react';
import { cleanup, render, screen, userEvent } from '@testing-library/react-native';
import { QuizAnswerGrid } from '@/components/quiz/QuizAnswerGrid';
import { ThemeProvider } from '@/context/ThemeContext';

type Props = React.ComponentProps<typeof QuizAnswerGrid>;

const renderGrid = (props: Partial<Props> = {}) =>
  render(
    <ThemeProvider initialMode="light">
      <QuizAnswerGrid
        prompt="Where was SASE founded?"
        options={['Tampa', 'Gainesville', 'Orlando']}
        {...props}
      />
    </ThemeProvider>,
  );

describe('QuizAnswerGrid', () => {
  afterEach(async () => {
    await cleanup();
  });

  it('sends the tapped answer', async () => {
    const onSelect = jest.fn();
    const user = userEvent.setup();
    await renderGrid({ onSelect });

    expect(screen.getAllByRole('radio')).toHaveLength(3);
    await user.press(screen.getByRole('radio', { name: /Answer B: Gainesville/ }));
    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it('ignores taps once answering is closed', async () => {
    const onSelect = jest.fn();
    const user = userEvent.setup();
    await renderGrid({ onSelect, disabled: true });

    const answer = screen.getByRole('radio', { name: /Answer C: Orlando/ });
    expect(answer).toBeDisabled();
    await user.press(answer);
    expect(onSelect).not.toHaveBeenCalled();
  });
});
