// Менеджери адмінки: спільний для сервера й браузера тип.
// Менеджер працює з одним проєктом: бачить його замовлення, оплати й користувачів.

export type Manager = {
  id: string;
  name: string;
  login: string;
  /** id проєкту з env (PROJECTS). */
  projectId: string;
  createdAt: string;
};
