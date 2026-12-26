-- What the map package holds, for tilemaker: only what is drawn. No names, because the names on the
-- map come from our own table (docs/specs/M1.1-first-ride.md).
node_keys = {}

local ROADS = {
  motorway = 4, trunk = 4, motorway_link = 4, trunk_link = 4, primary = 3, primary_link = 3,
  secondary = 2, secondary_link = 2, tertiary = 2, tertiary_link = 2,
  residential = 1, unclassified = 1, living_street = 1, road = 1,
  service = 0, track = 0, pedestrian = 0,
}
-- From which zoom on each kind is there, so that the whole governorate opens on a weak phone.
local FROM = { [4] = 8, [3] = 9, [2] = 11, [1] = 13, [0] = 14 }

local GREEN = {
  leisure = { park = true, garden = true, pitch = true },
  landuse = { forest = true, orchard = true, grass = true, farmland = true, meadow = true, cemetery = true },
  natural = { wood = true, scrub = true, grassland = true },
}

function node_function() end

function way_function()
  local kind = ROADS[Find("highway")]
  if kind and Find("area") ~= "yes" then
    Layer("road", false)
    MinZoom(FROM[kind])
    AttributeNumeric("kind", kind)
    return
  end
  if not IsClosed() then return end
  if Find("natural") == "water" then
    Layer("water", true)
  elseif Holds("building") then
    Layer("building", true)
  else
    for key, values in pairs(GREEN) do
      if values[Find(key)] then
        Layer("green", true)
        return
      end
    end
  end
end

function relation_scan_function()
  if Find("type") == "multipolygon" then Accept() end
end
