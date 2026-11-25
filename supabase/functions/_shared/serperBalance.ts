export function isSerperBalanceError(body: string): boolean {
  let message = body;
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed && typeof parsed === 'object' && 'message' in parsed && typeof parsed.message === 'string') message = parsed.message;
  } catch { /* Provider may return plain text. */ }
  return /not enough credits|insufficient credits/i.test(message);
}

export class SerperBalanceError extends Error {
  readonly code = 'SERPER_INSUFFICIENT_CREDITS';
  constructor() {
    super('Баланс Serper.dev исчерпан. Администратору нужно пополнить баланс сервиса поиска; это не кредиты вашего аккаунта. / The Serper.dev balance is empty. An administrator needs to top up the search service; your account credits are separate.');
    this.name = 'SerperBalanceError';
  }
}

export async function checkSerperBalance(response: Response): Promise<void> {
  if (!response.ok && isSerperBalanceError(await response.clone().text())) throw new SerperBalanceError();
}