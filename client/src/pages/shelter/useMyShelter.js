import { useAuth } from '../../context/AuthContext';
import { sheltersApi } from '../../api/shelters';
import useAsync from '../../lib/useAsync';

/** Loads the logged-in shelter user's shelter (null if not created yet). */
export default function useMyShelter() {
  const { user } = useAuth();
  return useAsync(() => (user.shelterId ? sheltersApi.get(user.shelterId) : Promise.resolve(null)), [user.shelterId]);
}
