import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/guards/auth.guard';

export const appRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage),
  },
  {
    path: 'home',
    loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage),
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/register.page').then((m) => m.RegisterPage),
  },
  {
    path: 'profile',
    canActivate: [authGuard],
    loadComponent: () => import('./features/profile/profile.page').then((m) => m.ProfilePage),
  },
  {
    path: 'discover',
    canActivate: [authGuard],
    loadComponent: () => import('./features/discover/discover.page').then((m) => m.DiscoverPage),
  },
  {
    path: 'discover/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./features/discover/campaign-detail.page').then((m) => m.CampaignDetailPage),
  },
  {
    path: 'campaigns',
    canActivate: [authGuard],
    loadComponent: () => import('./features/campaigns/my-campaigns.page').then((m) => m.MyCampaignsPage),
  },
  {
    path: 'campaigns/:id/quests',
    canActivate: [authGuard],
    loadComponent: () => import('./features/quests/quest-board.page').then((m) => m.QuestBoardPage),
  },
  {
    path: 'characters',
    canActivate: [authGuard],
    loadComponent: () => import('./features/characters/characters.page').then((m) => m.CharactersPage),
  },
  {
    path: 'schedule',
    canActivate: [authGuard],
    loadComponent: () => import('./features/schedule/schedule.page').then((m) => m.SchedulePage),
  },
  {
    path: 'notifications',
    canActivate: [authGuard],
    loadComponent: () => import('./features/notifications/notifications.page').then((m) => m.NotificationsPage),
  },
  {
    path: 'room/:sessionId',
    canActivate: [authGuard],
    loadComponent: () => import('./features/room/game-room.page').then((m) => m.GameRoomPage),
  },
  {
    path: 'gm',
    canActivate: [authGuard],
    loadComponent: () => import('./features/gm/gm-layout.component').then((m) => m.GmLayoutComponent),
    children: [
      {
        path: '',
        loadComponent: () => import('./features/gm/gm-dashboard.page').then((m) => m.GmDashboardPage),
      },
      {
        path: 'campaigns',
        loadComponent: () => import('./features/gm/gm-campaigns.page').then((m) => m.GmCampaignsPage),
      },
      {
        path: 'quests',
        loadComponent: () => import('./features/gm/gm-quests.page').then((m) => m.GmQuestsPage),
      },
      {
        path: 'story',
        loadComponent: () => import('./features/gm/gm-story.page').then((m) => m.GmStoryPage),
      },
      {
        path: 'players',
        loadComponent: () => import('./features/gm/gm-players.page').then((m) => m.GmPlayersPage),
      },
      {
        path: 'sessions',
        loadComponent: () => import('./features/gm/gm-sessions.page').then((m) => m.GmSessionsPage),
      },
      {
        path: 'reports',
        loadComponent: () => import('./features/gm/gm-reports.page').then((m) => m.GmReportsPage),
      },
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
