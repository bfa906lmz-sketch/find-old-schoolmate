import { initialState } from '../mock/database';
import { AppState, AuthSession, DataSourceMode, UserRole } from '../types/domain';

type Listener = (state: AppState) => void;

class AppStore {
  private state: AppState = { ...initialState };

  private listeners: Listener[] = [];

  getState() {
    return {
      ...this.state,
      authSession: { ...this.state.authSession },
    };
  }

  subscribe(listener: Listener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((item) => item !== listener);
    };
  }

  patch(patch: Partial<AppState>) {
    this.state = {
      ...this.state,
      ...patch,
      authSession: patch.authSession ? { ...patch.authSession } : { ...this.state.authSession },
    };
    this.listeners.forEach((listener) => listener(this.getState()));
  }

  setRole(role: UserRole) {
    this.patch({ actingRole: role });
  }

  setRegion(regionId: string) {
    this.patch({
      selectedRegionId: regionId,
      selectedSchoolId: '',
      selectedClassId: '',
    });
  }

  setSchool(schoolId: string) {
    this.patch({ selectedSchoolId: schoolId });
  }

  setClass(classId: string) {
    this.patch({ selectedClassId: classId });
  }

  setCurrentUser(userId: string) {
    this.patch({ currentUserId: userId });
  }

  setDataSource(dataSource: DataSourceMode) {
    this.patch({ dataSource });
  }

  setAuthSession(session: AuthSession) {
    this.patch({ authSession: session });
  }

  patchAuthSession(partial: Partial<AuthSession>) {
    this.patch({
      authSession: {
        ...this.state.authSession,
        ...partial,
      },
    });
  }
}

export const appStore = new AppStore();
