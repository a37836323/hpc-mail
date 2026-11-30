import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { ApiError } from '@/api/errors';
import { UsersPage } from './users-page';

const { listUsers, createUser } = vi.hoisted(() => ({
  listUsers: vi.fn().mockResolvedValue([]),
  createUser: vi.fn(),
}));
vi.mock('@/api/resources', () => ({ adminApi: { listUsers, createUser } }));
vi.mock('@/lib/use-session', () => ({ useCurrentUser: () => ({ id: 1 }) }));

it('validates the new user form and lets the administrator retry a duplicate username', async () => {
  createUser
    .mockRejectedValueOnce(new ApiError('用户名已存在', { code: 'conflict' }))
    .mockResolvedValueOnce({ username: 'new-user' });
  const user = userEvent.setup();
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <UsersPage />
    </QueryClientProvider>,
  );
  await user.click(screen.getByRole('button', { name: '新增用户' }));
  const submit = screen.getByRole('button', { name: '创建用户' });
  await user.click(submit);
  expect(screen.getByRole('alert')).toHaveTextContent('用户名');
  expect(createUser).not.toHaveBeenCalled();

  const username = screen.getByLabelText('用户名', { exact: true });
  await user.type(username, 'existing');
  await user.click(screen.getByRole('button', { name: '生成随机密码' }));
  const password = (screen.getByLabelText('初始密码') as HTMLInputElement).value;
  expect(password).toHaveLength(18);
  await user.click(submit);
  expect(await screen.findByRole('alert')).toHaveTextContent('用户名已存在');

  await user.clear(username);
  await user.type(username, 'NEW-USER');
  await user.click(submit);
  expect(await screen.findByRole('dialog', { name: '用户已创建' })).toBeInTheDocument();
  expect(createUser).toHaveBeenLastCalledWith({ username: 'new-user', password, role: 'user' });
  expect(screen.getByRole('button', { name: '复制密码' })).toBeInTheDocument();
  await waitFor(() => expect(listUsers).toHaveBeenCalledTimes(2));

  await user.click(screen.getByRole('button', { name: '完成' }));
  await user.click(screen.getByRole('button', { name: '新增用户' }));
  expect(screen.getByLabelText('初始密码')).toHaveValue('');
});
