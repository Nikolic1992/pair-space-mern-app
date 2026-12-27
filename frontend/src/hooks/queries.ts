import type { ChatMessage, MeetingType, Page } from "@contracts";
import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api } from "@/lib/api";

export const keys = {
  me: ["me"] as const,
  dashboard: ["dashboard"] as const,
  meetings: ["meetings"] as const,
  meeting: (code: string) => ["meeting", code] as const,
  summary: (code: string) => ["meeting", code, "summary"] as const,
  messages: (code: string) => ["meeting", code, "messages"] as const,
  requests: (code: string) => ["meeting", code, "requests"] as const,
  pair: (code: string) => ["meeting", code, "pair"] as const,
  interview: (code: string) => ["meeting", code, "interview"] as const,
};

export const useMe = () => useQuery({ queryKey: keys.me, queryFn: api.me, staleTime: 5 * 60_000 });
export const useDashboard = () => useQuery({ queryKey: keys.dashboard, queryFn: api.dashboard });

export const useMeetings = (scope: "open" | "history", type?: MeetingType) =>
  useInfiniteQuery({
    queryKey: [...keys.meetings, scope, type ?? "all"],
    queryFn: ({ pageParam }) => api.meetings({ scope, type, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

export const useMeeting = (code: string, poll = false) =>
  useQuery({
    queryKey: keys.meeting(code),
    queryFn: () => api.meeting(code),
    refetchInterval: poll ? 5_000 : false,
  });

export const useSummary = (code: string) =>
  useQuery({ queryKey: keys.summary(code), queryFn: () => api.summary(code) });

export const useMessages = (code: string) =>
  useInfiniteQuery({
    queryKey: keys.messages(code),
    queryFn: ({ pageParam }) => api.messages(code, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

/** Adds a live message to the newest page, once. */
export function appendMessage(client: QueryClient, code: string, message: ChatMessage) {
  client.setQueryData<InfiniteData<Page<ChatMessage>>>(keys.messages(code), (data) => {
    const [newest, ...older] = data?.pages ?? [];
    if (!data || !newest || newest.items.some((item) => item.id === message.id)) return data;
    return { ...data, pages: [{ ...newest, items: [...newest.items, message] }, ...older] };
  });
}

export const useJoinRequests = (code: string, enabled: boolean) =>
  useQuery({ queryKey: keys.requests(code), queryFn: () => api.joinRequests(code), enabled });

export const usePairSession = (code: string, enabled = true) =>
  useQuery({ queryKey: keys.pair(code), queryFn: () => api.pair(code), enabled });

export const useInterview = (code: string, enabled = true) =>
  useQuery({ queryKey: keys.interview(code), queryFn: () => api.interview(code), enabled });

export function useCreateMeeting() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.createMeeting,
    onSuccess: (meeting) => {
      client.setQueryData(keys.meeting(meeting.code), meeting);
      void client.invalidateQueries({ queryKey: keys.dashboard });
      void client.invalidateQueries({ queryKey: keys.meetings });
    },
  });
}

/** Mutations whose response is the new interview view. */
export function useInterviewMutation<Input>(
  code: string,
  mutationFn: (input: Input) => ReturnType<typeof api.interview>,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (view) => client.setQueryData(keys.interview(code), view),
  });
}
