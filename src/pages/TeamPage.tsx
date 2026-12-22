import { useEffect, useMemo, useState } from 'react';
import Layout from '../components/Layout';
import { useStore } from '../contexts/StoreContext';
import { useAuth } from '../contexts/AuthContext';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import { Users, Plus, Trash2, UserCheck, UserCog, Package, Eye, Ban, Unlock, Key } from 'lucide-react';
import AddEmployeeModal from '../components/AddEmployeeModal';
import { useToast } from '../components/ToastContainer';

type Profile = Database['public']['Tables']['profiles']['Row'] & {
  telegram_connected?: boolean;
};

const roleConfig: Record<string, { label: string; icon: typeof UserCheck; color: string }> = {
  seller: { label: 'Продавец', icon: UserCheck, color: 'text-blue-600' },
  manager: { label: 'Менеджер', icon: UserCog, color: 'text-indigo-600' },
  picker: { label: 'Сборщик', icon: Package, color: 'text-purple-600' },
};

/** Убирает лишние нули, пробелы и цифры в конце имени. */
function cleanDisplayName(raw: string | null | undefined): string {
  if (raw == null) return '';
  let s = String(raw).trim();
  // Нормализуем переносы и пробелы
  s = s.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  // Убираем " 0", "0", " ０" и т.п. в конце — повторяем пока есть
  const trailingZero = /[\s\u00A0\u200B]*(0|\u0660|\u06F0|\uFF10|\u3007)+[\s\u00A0\u200B]*$/u;
  while (trailingZero.test(s)) {
    s = s.replace(trailingZero, '').trim();
  }
  return s || '';
}

export default function TeamPage() {
  const { store } = useStore();
  const { profile: currentProfile } = useAuth();
  const { showToast } = useToast();
  const [team, setTeam] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedMember, setSelectedMember] = useState<Profile | null>(null);
  const [memberForPasswordReset, setMemberForPasswordReset] = useState<Profile | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordConfirm, setNewPasswordConfirm] = useState('');
  const [passwordResetSubmitting, setPasswordResetSubmitting] = useState(false);

  // Список для отображения: без владельца (все продавцы отображаются)
  const displayTeam = useMemo(() => team.filter((m) => m.role !== 'owner'), [team]);

  useEffect(() => {
    if (store?.id) {
      loadTeam();
    }
  }, [store?.id]);

  async function loadTeam() {
    if (!store?.id) return;

    try {
      const [profilesResult, telegramBotsResult] = await Promise.all([
        apiClient
          .from('profiles')
          .select('*')
          .eq('store_id', store.id)
          .neq('role', 'customer')
          .order('created_at', { ascending: true }),
        apiClient
          .from('telegram_bots')
          .select('user_id, chat_id, is_active')
          .eq('store_id', store.id)
          .eq('is_active', true),
      ]);

      if (profilesResult.error) throw profilesResult.error;
      const profilesData = profilesResult.data || [];

      if (telegramBotsResult.error) console.error('Error loading telegram bots:', telegramBotsResult.error);
      const telegramBots = telegramBotsResult.data || [];

      const enrichedProfiles = (profilesData || []).map((profile: Profile) => {
        const hasChatId = !!(profile as any).telegram_chat_id;
        const hasStoreBotConnection = telegramBots?.some((bot: any) => bot.user_id === profile.id);
        // Очищаем имя от лишних нулей в конце
        const cleanName = cleanDisplayName(profile.full_name);
        const roleLabel = roleConfig[profile.role]?.label;
        return {
          ...profile,
          full_name: cleanName || roleLabel || profile.full_name,
          telegram_connected: hasChatId || hasStoreBotConnection,
        };
      });

      setTeam(enrichedProfiles);
    } catch (error) {
      console.error('Error loading team:', error);
    } finally {
      setLoading(false);
    }
  }

  async function deleteEmployee(profileId: string) {
    if (!confirm('Удалить этого сотрудника? Это действие нельзя отменить.')) return;

    try {
      const result = await apiClient.from('profiles').delete().eq('id', profileId);
      if (result.error) throw result.error;
      setTeam(team.filter((p) => p.id !== profileId));
    } catch (error) {
      console.error('Error deleting employee:', error);
      alert('Ошибка при удалении сотрудника');
    }
  }

  async function toggleBlock(profileId: string, isBlocked: boolean) {
    const action = isBlocked ? 'заблокировать' : 'разблокировать';
    if (!confirm(`Вы уверены, что хотите ${action} этого сотрудника?`)) return;

    try {
      const result = await apiClient
        .from('profiles')
        .update({ is_blocked: isBlocked })
        .eq('id', profileId);
      if (result.error) throw result.error;
      setTeam(team.map((p) => (p.id === profileId ? { ...p, is_blocked: isBlocked } : p)));
      if (selectedMember?.id === profileId) {
        setSelectedMember({ ...selectedMember, is_blocked: isBlocked });
      }
    } catch (error) {
      console.error('Error toggling block:', error);
      alert('Ошибка при изменении статуса блокировки');
    }
  }

  async function submitPasswordReset() {
    if (!memberForPasswordReset) return;
    if (newPassword.length < 6) {
      showToast('Пароль должен содержать минимум 6 символов', 'warning');
      return;
    }
    if (newPassword !== newPasswordConfirm) {
      showToast('Пароли не совпадают', 'warning');
      return;
    }
    setPasswordResetSubmitting(true);
    try {
      const sessionData = localStorage.getItem('session');
      if (!sessionData) {
        showToast('Ошибка авторизации. Войдите снова.', 'error');
        return;
      }
      const session = JSON.parse(sessionData);
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/functions/reset-employee-password`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            profile_id: memberForPasswordReset.id,
            new_password: newPassword,
          }),
        }
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        const msg = result.error || result.message;
        if (response.status === 404 && (msg === 'Table not found' || String(msg).includes('Table not found'))) {
          throw new Error('Сервер не обновлён: смена пароля недоступна. На сервере выполните: php artisan route:clear && php artisan config:clear');
        }
        throw new Error(msg || 'Не удалось сменить пароль');
      }
      const name = cleanDisplayName(memberForPasswordReset.full_name) || 'Сотрудник';
      showToast(`Пароль для ${name} успешно изменён. Сообщите сотруднику новый пароль.`, 'success');
      setMemberForPasswordReset(null);
      setNewPassword('');
      setNewPasswordConfirm('');
    } catch (error) {
      console.error('Error resetting employee password:', error);
      showToast(error instanceof Error ? error.message : 'Ошибка при смене пароля', 'error');
    } finally {
      setPasswordResetSubmitting(false);
    }
  }

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Сотрудники</h1>
            <p className="text-sm sm:text-base text-gray-600 mt-1 sm:mt-2">Управление командой магазина</p>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 active:bg-blue-800 transition flex items-center justify-center gap-2 min-h-[44px] sm:min-h-0 text-sm sm:text-base"
          >
            <Plus className="w-5 h-5" />
            <span className="hidden sm:inline">Добавить сотрудника</span>
            <span className="sm:hidden">Добавить</span>
          </button>
        </div>

        <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
          {displayTeam.length === 0 ? (
            <div className="text-center py-12">
              <Users className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">Нет сотрудников</h3>
              <p className="text-gray-600 mb-6">
                Добавьте сотрудников для работы с системой
              </p>
              <button
                onClick={() => setShowAddModal(true)}
                className="px-6 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition"
              >
                Добавить первого сотрудника
              </button>
            </div>
          ) : (
            <>
              {/* Мобильный вид - карточки */}
              <div className="md:hidden space-y-3">
                {displayTeam.map((member) => {
                  const config = roleConfig[member.role] ?? roleConfig.seller;
                  const Icon = config.icon;
                  return (
                    <div key={member.id} className="border border-gray-200 rounded-lg p-4 space-y-3">
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-gray-900 text-base mb-1">
                            {cleanDisplayName(member.full_name) || '—'}
                          </div>
                          <div className="flex items-center gap-2 mb-2">
                            <Icon className={`w-4 h-4 ${config.color} flex-shrink-0`} />
                            <span className="text-sm font-medium text-gray-700">{config.label}</span>
                            {member.is_blocked ? (
                              <span className="text-xs px-2 py-0.5 bg-red-100 text-red-700 rounded-full font-medium">Заблокирован</span>
                            ) : null}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setSelectedMember(member)}
                            className="p-2 text-blue-600 hover:bg-blue-50 active:bg-blue-100 rounded-lg transition min-h-[44px] min-w-[44px] flex items-center justify-center flex-shrink-0"
                            title="Просмотр"
                          >
                            <Eye className="w-5 h-5" />
                          </button>
                          <button
                            onClick={() => { setMemberForPasswordReset(member); setNewPassword(''); setNewPasswordConfirm(''); }}
                            className="p-2 text-gray-600 hover:bg-gray-100 active:bg-gray-200 rounded-lg transition min-h-[44px] min-w-[44px] flex items-center justify-center flex-shrink-0"
                            title="Сменить пароль"
                          >
                            <Key className="w-5 h-5" />
                          </button>
                          {member.id !== currentProfile?.id && (
                            member.is_blocked ? (
                              <button
                                onClick={() => toggleBlock(member.id, false)}
                                className="p-2 text-green-600 hover:bg-green-50 active:bg-green-100 rounded-lg transition min-h-[44px] min-w-[44px] flex items-center justify-center flex-shrink-0"
                                title="Разблокировать"
                              >
                                <Unlock className="w-5 h-5" />
                              </button>
                            ) : (
                              <button
                                onClick={() => toggleBlock(member.id, true)}
                                className="p-2 text-amber-600 hover:bg-amber-50 active:bg-amber-100 rounded-lg transition min-h-[44px] min-w-[44px] flex items-center justify-center flex-shrink-0"
                                title="Заблокировать"
                              >
                                <Ban className="w-5 h-5" />
                              </button>
                            )
                          )}
{(member.role !== 'seller' && member.role !== 'owner') && (
                              <button
                              onClick={() => deleteEmployee(member.id)}
                              className="p-2 text-red-600 hover:bg-red-50 active:bg-red-100 rounded-lg transition min-h-[44px] min-w-[44px] flex items-center justify-center flex-shrink-0"
                            >
                              <Trash2 className="w-5 h-5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2 text-sm">
                        {member.phone && (
                          <div className="flex items-center justify-between">
                            <span className="text-gray-500">Телефон:</span>
                            <a href={`tel:${member.phone}`} className="text-blue-600 hover:underline">{member.phone}</a>
                          </div>
                        )}
                        {member.telegram_connected && (
                          <div className="flex items-center justify-between">
                            <span className="text-gray-500">Telegram:</span>
                            <span className="text-green-600 font-medium">✓ Подключен</span>
                          </div>
                        )}
                        <div className="flex items-center justify-between">
                          <span className="text-gray-500">Добавлен:</span>
                          <span className="text-gray-900">{new Date(member.created_at).toLocaleDateString('ru-RU')}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Десктопный вид - таблица */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                      Имя
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                      Роль
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                      Телефон
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                      Telegram
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">
                      Добавлен
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold text-gray-700">
                      Действия
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {displayTeam.map((member) => {
                    const config = roleConfig[member.role] ?? roleConfig.seller;
                    const Icon = config.icon;
                    return (
                      <tr key={member.id} className={`hover:bg-gray-50 ${member.is_blocked ? 'bg-red-50' : ''}`}>
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <div className="font-medium text-gray-900">
                              {cleanDisplayName(member.full_name) || '—'}
                            </div>
                            {member.is_blocked ? (
                              <span className="text-xs px-2 py-0.5 bg-red-100 text-red-700 rounded-full font-medium">Заблокирован</span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <Icon className={`w-5 h-5 ${config.color}`} />
                            <span className="text-sm font-medium">{config.label}</span>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-600">
                          {member.phone || '—'}
                        </td>
                        <td className="px-4 py-4 text-sm">
                          {member.telegram_connected ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-green-50 text-green-700 rounded-full text-xs font-medium">
                              <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                              </svg>
                              Подключен
                            </span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-600">
                          {new Date(member.created_at).toLocaleDateString('ru-RU')}
                        </td>
                        <td className="px-4 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => setSelectedMember(member)}
                              className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition inline-flex items-center"
                              title="Просмотр"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => { setMemberForPasswordReset(member); setNewPassword(''); setNewPasswordConfirm(''); }}
                              className="p-2 text-gray-600 hover:bg-gray-50 rounded-lg transition inline-flex items-center"
                              title="Сменить пароль"
                            >
                              <Key className="w-4 h-4" />
                            </button>
                            {member.id !== currentProfile?.id && (
                              member.is_blocked ? (
                                <button
                                  onClick={() => toggleBlock(member.id, false)}
                                  className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition inline-flex items-center"
                                  title="Разблокировать"
                                >
                                  <Unlock className="w-4 h-4" />
                                </button>
                              ) : (
                                <button
                                  onClick={() => toggleBlock(member.id, true)}
                                  className="p-2 text-amber-600 hover:bg-amber-50 rounded-lg transition inline-flex items-center"
                                  title="Заблокировать"
                                >
                                  <Ban className="w-4 h-4" />
                                </button>
                              )
                            )}
                            {(member.role !== 'seller' && member.role !== 'owner') && (
                              <button
                                onClick={() => deleteEmployee(member.id)}
                                className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition inline-flex items-center"
                                title="Удалить"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div className="grid grid-cols-1 xs:grid-cols-3 gap-3 sm:gap-4 lg:gap-6">
          {Object.entries(roleConfig)
            .filter(([role]) => role !== 'customer')
            .map(([role, config]) => {
              const Icon = config.icon;
              const count = displayTeam.filter((m) => m.role === role).length;
              return (
                <div
                  key={role}
                  className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6"
                >
                  <div className="flex items-center justify-between">
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm text-gray-600 mb-1 truncate">{config.label}</div>
                      <div className="text-2xl sm:text-3xl font-bold text-gray-900">{count}</div>
                      <div className="text-xs text-gray-500 mt-0.5">сотрудников</div>
                    </div>
                    <div className={`${config.color} bg-opacity-10 p-3 sm:p-4 rounded-lg sm:rounded-xl flex-shrink-0`}>
                      <Icon className={`w-6 h-6 sm:w-8 sm:h-8 ${config.color}`} />
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      <AddEmployeeModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSuccess={loadTeam}
      />

      {selectedMember && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-bold text-gray-900">Информация о сотруднике</h3>
              <button
                onClick={() => setSelectedMember(null)}
                className="text-gray-400 hover:text-gray-600 transition"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <div className="text-sm text-gray-500 mb-1">Имя</div>
                <div className="text-base font-medium text-gray-900">
                  {cleanDisplayName(selectedMember.full_name) || '—'}
                </div>
              </div>

              <div>
                <div className="text-sm text-gray-500 mb-1">Роль</div>
                <div className="flex items-center gap-2">
                  {(() => {
                    const config = roleConfig[selectedMember.role] ?? roleConfig.seller;
                    const Icon = config.icon;
                    return (
                      <>
                        <Icon className={`w-5 h-5 ${config.color}`} />
                        <span className="text-base font-medium text-gray-900">{config.label}</span>
                      </>
                    );
                  })()}
                </div>
              </div>

              {selectedMember.phone && (
                <div>
                  <div className="text-sm text-gray-500 mb-1">Телефон</div>
                  <a href={`tel:${selectedMember.phone}`} className="text-base text-blue-600 hover:underline">
                    {selectedMember.phone}
                  </a>
                </div>
              )}

              <div>
                <div className="text-sm text-gray-500 mb-1">Telegram</div>
                {selectedMember.telegram_connected ? (
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-50 text-green-700 rounded-full text-sm font-medium">
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                      Подключен
                    </span>
                  </div>
                ) : (
                  <div className="text-base text-gray-400">Не подключен</div>
                )}
              </div>

              <div>
                <div className="text-sm text-gray-500 mb-1">Дата добавления</div>
                <div className="text-base text-gray-900">
                  {new Date(selectedMember.created_at).toLocaleDateString('ru-RU', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </div>
              </div>

              <div>
                <div className="text-sm text-gray-500 mb-1">Статус доступа</div>
                <div className="text-base font-medium">
                  {selectedMember.is_blocked ? (
                    <span className="text-red-600">Заблокирован</span>
                  ) : (
                    <span className="text-green-600">Активен</span>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              {selectedMember.id !== currentProfile?.id && (
                selectedMember.is_blocked ? (
                  <button
                    onClick={() => {
                      toggleBlock(selectedMember.id, false);
                    }}
                    className="flex-1 min-w-[120px] px-4 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 transition flex items-center justify-center gap-2"
                  >
                    <Unlock className="w-4 h-4" />
                    Разблокировать
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      toggleBlock(selectedMember.id, true);
                    }}
                    className="flex-1 min-w-[120px] px-4 py-2.5 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition flex items-center justify-center gap-2"
                  >
                    <Ban className="w-4 h-4" />
                    Заблокировать
                  </button>
                )
              )}
              {(selectedMember.role !== 'seller' && selectedMember.role !== 'owner') && (
                <button
                  onClick={() => {
                    setSelectedMember(null);
                    deleteEmployee(selectedMember.id);
                  }}
                  className="flex-1 min-w-[120px] px-4 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-700 transition flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  Удалить
                </button>
              )}
              <button
                onClick={() => {
                  setMemberForPasswordReset(selectedMember);
                  setNewPassword('');
                  setNewPasswordConfirm('');
                  setSelectedMember(null);
                }}
                className="flex-1 min-w-[120px] px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center justify-center gap-2"
              >
                <Key className="w-4 h-4" />
                Сменить пароль
              </button>
              <button
                onClick={() => setSelectedMember(null)}
                className="flex-1 min-w-[120px] px-4 py-2.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
              >
                Закрыть
              </button>
            </div>
          </div>
        </div>
      )}

      {memberForPasswordReset && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[60]">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Сменить пароль сотрудника</h3>
            <p className="text-sm text-gray-600 mb-4">
              {cleanDisplayName(memberForPasswordReset.full_name) || 'Сотрудник'}
            </p>
            <div className="space-y-4">
              <div>
                <label htmlFor="new-password" className="block text-sm font-medium text-gray-700 mb-1">Новый пароль (мин. 6 символов)</label>
                <input
                  id="new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="••••••••"
                  autoComplete="new-password"
                />
              </div>
              <div>
                <label htmlFor="new-password-confirm" className="block text-sm font-medium text-gray-700 mb-1">Подтвердите пароль</label>
                <input
                  id="new-password-confirm"
                  type="password"
                  value={newPasswordConfirm}
                  onChange={(e) => setNewPasswordConfirm(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="••••••••"
                  autoComplete="new-password"
                />
              </div>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                onClick={submitPasswordReset}
                disabled={passwordResetSubmitting || newPassword.length < 6 || newPassword !== newPasswordConfirm}
                className="flex-1 min-w-[120px] px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {passwordResetSubmitting ? 'Сохранение…' : 'Сменить пароль'}
              </button>
              <button
                onClick={() => {
                  setMemberForPasswordReset(null);
                  setNewPassword('');
                  setNewPasswordConfirm('');
                }}
                disabled={passwordResetSubmitting}
                className="flex-1 min-w-[120px] px-4 py-2.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition disabled:opacity-50"
              >
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
