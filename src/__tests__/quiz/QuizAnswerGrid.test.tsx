import React from 'react';
import { cleanup, render, screen, userEvent } from '@testing-library/react-native';
import { QuizAnswerGrid } from '@/components/quiz/QuizAnswerGrid';
import { ThemeProvider } from '@/context/ThemeContext';

type Props = React.ComponentProps<typeof QuizAnswerGrid>;

const renderGrid = (props: Partial<Props> = {}) =>
  render(
    <ThemeProvider initialMode="light">
      <QuizAnswerGrid
        options={['Tampa', 'Gainesville', 'Orlando']}
        selectedOption={null}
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

  it('marks the locked-in answer and stops further taps', async () => {
    const onSelect = jest.fn();
    const user = userEvent.setup();
    await renderGrid({ onSelect, selectedOption: 0, disabled: true });

    const picked = screen.getByRole('radio', { name: /Answer A: Tampa, your answer/ });
    expect(picked).toBeSelected();
    expect(picked).toBeDisabled();
    await user.press(screen.getByRole('radio', { name: /Answer C/ }));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('shows the correct answer and counts after the reveal', async () => {
    await renderGrid({ selectedOption: 0, correctOption: 1, optionCounts: [4, 9, 2] });

    expect(
      screen.getByRole('radio', { name: 'Answer B: Gainesville, correct answer, 9 picked' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('radio', { name: 'Answer A: Tampa, your answer, 4 picked' }),
    ).toBeTruthy();
  });
});
