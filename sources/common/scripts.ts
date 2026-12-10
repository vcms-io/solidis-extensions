export const RELEASE_SCRIPT = `
-- KEYS[1]: lockKey
-- ARGV[1]: lockValue

-- Check if the lock still belongs to us before releasing it
local value = redis.call('GET', KEYS[1])
if value == ARGV[1] then
  return redis.call('DEL', KEYS[1])
else
  return 0
end
`;
