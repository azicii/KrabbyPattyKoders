import { ArrowLeft, Sun, Moon, UserPlus, Zap, Clock, Check, X, Loader2, Trash2, CheckCircle2, ShieldBan, Flame, UserMinus } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { User } from './UserSearch.tsx';

export interface PendingRequest {
  friendId: string;
  habitName: string;
  icon: string;
  color: string;
}

// Internal interface for raw database requests
interface DBRequest {
  id: number;
  senderId: string;
  receiverId: string;
  status: string;
}

interface FriendsListProps {
  isDark: boolean;
  onToggleDark: () => void;
  onBack?: () => void;
  onSelectFriend?: (user: User) => void;
  onFindFriends?: () => void;
  onRemoveFriend?: (friendId: string, friendName: string) => Promise<boolean>;
  onBlockSuccess?: () => void; // BLOCK_PARENT_REFRESH // Updated signature
  currentUserId: string; // From App.tsx
  refreshKey: number;
  multiSelectMode?: boolean;
  showGroupSelectionPanel?: boolean;
  singleSelectMode?: boolean;
  selectedFriendIds?: string[];
  onToggleFriendSelection?: (friend: User) => void;
    onFinishMultiSelect?: () => void;
    onOpenProfile?: (
        userName: string
    ) => void;
}

export function FriendsList({
    isDark,
    onToggleDark,
    onBack,
    onSelectFriend,
    onFindFriends,
    onRemoveFriend,
    onBlockSuccess,
    currentUserId,
    refreshKey,
    multiSelectMode = false,
    showGroupSelectionPanel = true,
    singleSelectMode = false,
    selectedFriendIds = [],
    onOpenProfile,
    onToggleFriendSelection,
    onFinishMultiSelect
}: FriendsListProps) {
  const [friends, setFriends] = useState<User[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<(User & { requestId: number })[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<number | null>(null);

  // PICABILITY_FRIEND_SWIPE_V1
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState(0);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const swipeStart = useRef<{
    id: string;
    x: number;
    y: number;
    base: number;
    horizontal: boolean;
  } | null>(null);

  const suppressClickUntil = useRef(0);
  const swipeWidth = 136;
  const selectionMode = multiSelectMode || singleSelectMode;

  useEffect(() => {
    setOpenSwipeId(null);
    setDraggingId(null);
    setDragOffset(0);
    swipeStart.current = null;
  }, [refreshKey, multiSelectMode, singleSelectMode]);

  // Feedback states
  const [showSuccess, setShowSuccess] = useState(false);
  const [removedName, setRemovedName] = useState("");

    // const BASE_URL = 'http://localhost:5232';
    const BASE_URL = 'https://kbk-picability-backend.onrender.com';

    useEffect(() => {
        fetchData();
    }, [currentUserId, refreshKey]);

  const fetchData = async () => {
    try {
      setLoading(true);

        const savedUser = localStorage.getItem('picabilityUser');
        const token = savedUser ? JSON.parse(savedUser).token : null;

        const [friendsRes, requestsRes] = await Promise.all([
            fetch(`${BASE_URL}/api/Friends/mine`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }),
            fetch(`${BASE_URL}/api/FriendRequests`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            })
        ]);

      const friendsData = await friendsRes.json();
      const requestsData = await requestsRes.json();

      setFriends(friendsData.map((u: any) => ({
        id: u.id,
        name: u.userName,
        username: `@${u.userName.toLowerCase().replace(/\s+/g, '')}`,
        avatar: u.userName.substring(0, 2).toUpperCase()
      })));

        const pendingRequests =
            requestsData.filter(
                (request: any) =>
                    request.status ===
                    'Pending' &&
                    request.receiverId ===
                    currentUserId
            );

        const incoming =
            await Promise.all(
                pendingRequests.map(
                    async (
                        request: any
                    ) => {
                        const senderResponse =
                            await fetch(
                                `${BASE_URL}/api/Users/${encodeURIComponent(
                                    request.senderId
                                )}`,
                                {
                                    headers: {
                                        Authorization:
                                            `Bearer ${token}`
                                    }
                                }
                            );

                        if (
                            !senderResponse.ok
                        ) {
                            return {
                                id:
                                    request.senderId,

                                requestId:
                                    request.id,

                                name:
                                    'Unknown',

                                username:
                                    '@user',

                                avatar:
                                    '??'
                            };
                        }

                        const sender =
                            await senderResponse.json();

                        return {
                            id:
                                sender.id,

                            requestId:
                                request.id,

                            name:
                                sender.userName,

                            username:
                                `@${sender.userName
                                    .toLowerCase()
                                    .replace(
                                        /\s+/g,
                                        ''
                                    )}`,

                            avatar:
                                sender.userName
                                    .substring(
                                        0,
                                        2
                                    )
                                    .toUpperCase()
                        };
                    }
                )
            );

        setIncomingRequests(
            incoming
        );
    } catch (err) {
      console.error("Error loading friends:", err);
    } finally {
      setLoading(false);
    }
  };

  // BLOCK_FRIEND_ACTION
  const [blockingFriendId, setBlockingFriendId] = useState<string | null>(null);

  const handleBlockFriend = async (friendId: string, friendName: string) => {
    if (blockingFriendId) return;

    const confirmed = window.confirm(
      `Block ${friendName}?

This permanently deletes your friendship and all streaks you share, including shared group streaks. Other group members may lose those streaks too.

You will no longer be able to interact with each other. Unblocking later will not restore deleted friendships or streaks.

Continue?`
    );

    if (!confirmed) return;

    setBlockingFriendId(friendId);

    try {
      const savedUser = localStorage.getItem('picabilityUser');
      const token = savedUser ? JSON.parse(savedUser).token : null;

      if (!token) {
        throw new Error('You must be signed in to block someone.');
      }

      const response = await fetch(
        `${BASE_URL}/api/user-blocks/${encodeURIComponent(friendId)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      if (!response.ok) {
        throw new Error(`Blocking failed (${response.status}).`);
      }

      setFriends(prev => prev.filter(friend => friend.id !== friendId));
      onBlockSuccess?.();
      await fetchData();

      window.alert(`${friendName} has been blocked.`);
    } catch (error) {
      console.error('Error blocking user:', error);
      window.alert(
        error instanceof Error ? error.message : 'Unable to block this user.'
      );
    } finally {
      setBlockingFriendId(null);
    }
  };
  const handleUnfriend = async (friendId: string, friendName: string) => {
    const success = await onRemoveFriend?.(friendId, friendName);
    if (success) {
      // 1. Immediately remove from local UI list
      setFriends(prev => prev.filter(f => f.id !== friendId));

      // 2. Show the success popup
      setRemovedName(friendName);
      setShowSuccess(true);

      // 3. Hide popup after 3 seconds
      setTimeout(() => setShowSuccess(false), 3000);
    }
  };

  const handleAccept = async (requestId: number) => {
    setActionId(requestId);
    try {
        const savedUser = localStorage.getItem('picabilityUser');
        const token = savedUser ? JSON.parse(savedUser).token : null;

        const res = await fetch(`${BASE_URL}/api/Friends/accept/${requestId}`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`
            }
        });
      if (res.ok) fetchData();
    } finally {
      setActionId(null);
    }
  };

  const handleReject = async (requestId: number) => {
    setActionId(requestId);
    try {
        const savedUser = localStorage.getItem('picabilityUser');
        const token = savedUser ? JSON.parse(savedUser).token : null;

        const res = await fetch(`${BASE_URL}/api/Friends/reject/${requestId}`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`
            }
        });
      if (res.ok) fetchData();
    } finally {
      setActionId(null);
    }
  };

  return (
    <div className={`min-h-screen p-6 transition-colors duration-300 relative overflow-hidden ${isDark ? 'bg-slate-900' : 'bg-slate-50'}`}>

      {/* SUCCESS POPUP */}
      {showSuccess && (
        <div className="fixed top-10 left-1/2 -translate-x-1/2 z-[100] animate-in fade-in slide-in-from-top-4 duration-300">
          <div className={`flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl border ${
            isDark ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-white border-slate-100 text-slate-800'
          }`}>
            <div className="w-10 h-10 rounded-full bg-rose-500/20 flex items-center justify-center">
              <Trash2 className="w-5 h-5 text-rose-500" />
            </div>
            <div>
              <p className="font-bold text-sm">{removedName} removed</p>
              <p className="text-xs text-slate-500 font-medium">Friendship & streaks deleted.</p>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between mb-8">
              <button
                  onClick={onBack}
                  className={`hidden md:flex items-center justify-center p-3 rounded-2xl ${isDark ? 'bg-slate-800' : 'bg-white shadow-sm'}`}
              >
                  <ArrowLeft className={isDark ? 'text-slate-300' : 'text-slate-700'} />
              </button>
        <h1 className={`text-2xl font-semibold ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>My Friends</h1>
        <button onClick={onToggleDark} className={`p-3 rounded-2xl ${isDark ? 'bg-slate-800' : 'bg-white shadow-sm'}`}>{isDark ? <Sun className="text-amber-400" /> : <Moon className="text-slate-600" />}</button>
          </div>

      <div className="max-w-2xl mx-auto space-y-6">
        {/* Find Friends Button */}
        <button onClick={onFindFriends} className={`w-full flex items-center justify-center gap-3 p-5 rounded-3xl font-semibold transition-all ${isDark ? 'bg-slate-800/50 text-slate-100 hover:bg-slate-800' : 'bg-white text-slate-800 hover:bg-slate-50 shadow-sm'}`}>
          <UserPlus className="text-teal-500" /> Find New Friends
        </button>

        {/* Incoming Requests Section */}
        {incomingRequests.length > 0 && (
          <div className="space-y-3">
            <h2 className={`text-sm font-bold uppercase tracking-wider px-2 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>Pending Invites</h2>
            {incomingRequests.map(req => (
              <div key={req.requestId} className={`flex items-center justify-between p-4 rounded-3xl ${isDark ? 'bg-amber-900/10 border border-amber-900/20' : 'bg-amber-50 border border-amber-100'}`}>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-amber-500 flex items-center justify-center text-white font-bold">{req.avatar}</div>
                  <div>
                            <button
                                type="button"
                                onClick={() =>
                                    onOpenProfile?.(
                                        req.name
                                    )
                                }
                                className={`font-semibold hover:underline underline-offset-2 ${isDark
                                        ? 'text-slate-100'
                                        : 'text-slate-800'
                                    }`}
                            >
                                {req.name}
                            </button>
                    <p className="text-xs text-slate-500">wants to be friends</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => handleAccept(req.requestId)} disabled={actionId === req.requestId} className="p-2 rounded-xl bg-teal-600 text-white hover:bg-teal-500"><Check className="w-5 h-5" /></button>
                  <button onClick={() => handleReject(req.requestId)} disabled={actionId === req.requestId} className="p-2 rounded-xl bg-slate-700 text-slate-300 hover:bg-red-500"><X className="w-5 h-5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Friends List Section */}
        <div className="space-y-3">
          <h2 className={`text-sm font-bold uppercase tracking-wider px-2 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>Friends</h2>
          {loading ? (
             <div className="flex justify-center py-10"><Loader2 className="animate-spin text-teal-500" /></div>
          ) : friends.length > 0 ? (
                          friends.map(friend => {
                              const isSelected =
                                  selectedFriendIds.includes(friend.id);

                              return (
  <div
    key={friend.id}
    data-friend-swipe={!selectionMode ? 'true' : undefined}
    data-friend-swipe-open={openSwipeId === friend.id ? 'true' : 'false'}
    className="relative w-full overflow-hidden rounded-3xl"
    style={{ touchAction: 'pan-y' }}
    onPointerDown={event => {
      if (selectionMode || !event.isPrimary || event.button !== 0) return;

      swipeStart.current = {
        id: friend.id,
        x: event.clientX,
        y: event.clientY,
        base: openSwipeId === friend.id ? swipeWidth : 0,
        horizontal: false
      };
    }}
    onPointerMove={event => {
      const start = swipeStart.current;
      if (!start || start.id !== friend.id) return;

      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;

      if (!start.horizontal) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
          swipeStart.current = null;
          return;
        }

        if (Math.abs(dx) < 10 || Math.abs(dx) <= Math.abs(dy)) return;
        if (dx < 0 && start.base === 0) {
          swipeStart.current = null;
          return;
        }

        start.horizontal = true;
        event.currentTarget.setAttribute('data-friend-swipe-active', 'true');
        event.currentTarget.setPointerCapture(event.pointerId);
        setOpenSwipeId(null);
        setDraggingId(friend.id);
      }

      setDragOffset(Math.max(0, Math.min(swipeWidth, start.base + dx)));
    }}
    onPointerUp={event => {
      event.currentTarget.removeAttribute('data-friend-swipe-active');
      const start = swipeStart.current;
      swipeStart.current = null;

      if (!start || start.id !== friend.id || !start.horizontal) return;

      const offset = start.base + event.clientX - start.x;
      setOpenSwipeId(offset >= swipeWidth / 2 ? friend.id : null);
      setDraggingId(null);
      setDragOffset(0);
      suppressClickUntil.current = Date.now() + 350;

      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    }}
    onPointerCancel={event => {
      event.currentTarget.removeAttribute('data-friend-swipe-active');
      swipeStart.current = null;
      setDraggingId(null);
      setDragOffset(0);
    }}
  >
    {!selectionMode && (
      <div className="absolute inset-y-0 left-0 flex w-[136px]">
        <button
          type="button"
          tabIndex={openSwipeId === friend.id ? 0 : -1}
          aria-label={`Block ${friend.name}`}
          disabled={blockingFriendId !== null}
          onClick={() => {
            setOpenSwipeId(null);
            void handleBlockFriend(friend.id, friend.name);
          }}
          className="w-1/2 flex flex-col items-center justify-center gap-1 bg-rose-600 text-white"
        >
          <ShieldBan className="w-5 h-5" />
          <span className="text-xs font-semibold">Block</span>
        </button>

        <button
          type="button"
          tabIndex={openSwipeId === friend.id ? 0 : -1}
          aria-label={`Unfriend ${friend.name}`}
          onClick={() => {
            setOpenSwipeId(null);
            void handleUnfriend(friend.id, friend.name);
          }}
          className="w-1/2 flex flex-col items-center justify-center gap-1 bg-amber-600 text-white"
        >
          <UserMinus className="w-5 h-5" />
          <span className="text-xs font-semibold">Unfriend</span>
        </button>
      </div>
    )}

    <div
      className={`relative flex w-full items-center gap-2 rounded-3xl p-4 ${
        draggingId === friend.id ? '' : 'transition-transform duration-200 ease-out'
      } ${
        isSelected && multiSelectMode
          ? 'ring-2 ring-inset ring-teal-500 bg-teal-500/10'
          : isDark ? 'bg-slate-800' : 'bg-white shadow-sm'
      }`}
      style={{
        transform: `translateX(${
          selectionMode ? 0 :
          draggingId === friend.id ? dragOffset :
          openSwipeId === friend.id ? swipeWidth : 0
        }px)`
      }}
    >
      <button
        type="button"
        className="flex flex-1 min-w-0 items-center gap-4 text-left"
        onClick={() => {
          if (Date.now() < suppressClickUntil.current) return;

          if (openSwipeId) {
            setOpenSwipeId(null);
            return;
          }

          if (multiSelectMode) {
            onToggleFriendSelection?.(friend);
          } else if (singleSelectMode) {
            onSelectFriend?.(friend);
          } else {
            onOpenProfile?.(friend.name);
          }
        }}
      >
        <div className="w-14 h-14 shrink-0 rounded-2xl bg-gradient-to-br from-teal-500 to-cyan-600 flex items-center justify-center text-white font-bold">
          {friend.avatar}
        </div>

        <div className="min-w-0 flex-1">
          <h3 className={`truncate font-semibold ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
            {friend.name}
          </h3>
          <p className="truncate text-sm text-slate-500">
            {friend.username}
          </p>
        </div>

        {multiSelectMode && (
          <div className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center border-2 ${
            isSelected ? 'bg-teal-500 border-teal-500 text-white' :
            isDark ? 'border-slate-600' : 'border-slate-300'
          }`}>
            {isSelected && <Check className="w-4 h-4" />}
          </div>
        )}
      </button>

      {!selectionMode && (
        <button
          type="button"
          title={`Start streak with ${friend.name}`}
          aria-label={`Start streak with ${friend.name}`}
          className={`shrink-0 w-12 h-12 rounded-2xl flex items-center justify-center text-orange-400 ${
            isDark ? 'bg-slate-700' : 'bg-orange-50'
          }`}
          onClick={() => {
            if (Date.now() < suppressClickUntil.current) return;
            if (openSwipeId) {
              setOpenSwipeId(null);
              return;
            }
            onSelectFriend?.(friend);
          }}
        >
          <Flame className="w-6 h-6" />
        </button>
      )}
    </div>
  </div>
);
                          })
          ) : (
            <div className="text-center py-10 text-slate-500">No friends yet. Start searching!</div>
          )}
        </div>
      </div>

      {/* PICABILITY_GROUP_SELECTION_BOTTOM_V1 */}
      {multiSelectMode && showGroupSelectionPanel && (
        <>
          <div
            className="picability-group-selection-spacer"
            aria-hidden="true"
          />

          {createPortal(
            <div className="picability-group-selection-dock">
              <div
                className={`mx-auto max-w-2xl flex items-center justify-between gap-3 rounded-3xl border px-4 py-3 shadow-xl ${
                  isDark
                    ? 'bg-slate-900 border-teal-500/30'
                    : 'bg-white border-teal-200'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <h2
                    className={`text-sm font-semibold ${
                      isDark
                        ? 'text-slate-100'
                        : 'text-slate-800'
                    }`}
                  >
                    Select group participants
                  </h2>

                  <p
                    aria-live="polite"
                    className={`mt-1 text-sm ${
                      isDark
                        ? 'text-slate-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {selectedFriendIds.length} selected
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onFinishMultiSelect}
                  disabled={selectedFriendIds.length < 2}
                  className={`shrink-0 min-h-11 rounded-2xl px-5 py-3 font-semibold transition-all ${
                    selectedFriendIds.length >= 2
                      ? 'bg-teal-600 text-white hover:bg-teal-500'
                      : isDark
                        ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  Done
                </button>
              </div>
            </div>,
            document.body
          )}
        </>
      )}
    </div>
  );
}
