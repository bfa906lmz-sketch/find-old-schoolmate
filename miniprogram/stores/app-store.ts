import { initialState, users } from '../mock/database';
import { AppState, PrivacySettings, UserRole } from '../types/domain';

type Listener = (state: AppState) => void;

class AppStore {
  private state: AppState = { ...initialState };

  private listeners: Listener[] = [];

  getState() {
    return { ...this.state };
  }

  subscribe(listener: Listener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((item) => item !== listener);
    };
  }

  patch(patch: Partial<AppState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener(this.getState()));
  }

  setRole(role: UserRole) {
    this.patch({ actingRole: role });
  }

  setRegion(regionId: string) {
    this.patch({ selectedRegionId: regionId });
  }

  setSchool(schoolId: string) {
    this.patch({ selectedSchoolId: schoolId });
  }

  setClass(classId: string) {
    this.patch({ selectedClassId: classId });
  }

  updatePrivacySettings(partial: Partial<PrivacySettings>) {
    const me = users.find((user) => user.id === this.state.currentUserId);
    if (!me) {
      return;
    }
    me.privacy = { ...me.privacy, ...partial };
    this.patch({});
  }
}

export const appStore = new AppStore();
