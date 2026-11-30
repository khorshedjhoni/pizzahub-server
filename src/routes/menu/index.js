import { Router } from "express";
import { ObjectId } from "mongodb";
import { getDb } from "../../config/db.js";
import { verifyToken } from "../../middleware/auth.js";
import ApiError from "../../utils/ApiError.js";
import sendResponse from "../../utils/apiResponse.js";

const router = Router();

// Get current user's favorite menu items
router.get("/me/favorites", verifyToken, async (req, res, next) => {
  try {
    const db = getDb();
    const userId = ObjectId.isValid(req.user.id)
      ? new ObjectId(req.user.id)
      : req.user.id;

    const user = await db
      .collection("users")
      .findOne({ _id: userId }, { projection: { favorites: 1 } });

    const favoriteIds = Array.isArray(user?.favorites) ? user.favorites : [];
    const objectIds = favoriteIds
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id));

    if (objectIds.length === 0) {
      return sendResponse(res, { data: [] });
    }

    const items = await db
      .collection("menuItems")
      .find({ _id: { $in: objectIds } })
      .toArray();

    sendResponse(res, { data: items });
  } catch (err) {
    next(err);
  }
});

// Toggle a menu item in current user's favorites
router.post("/me/favorites/:itemId", verifyToken, async (req, res, next) => {
  try {
    const { itemId } = req.params;
    if (!ObjectId.isValid(itemId)) {
      throw new ApiError(400, "Invalid menu item ID");
    }

    const db = getDb();
    const itemExists = await db
      .collection("menuItems")
      .findOne({ _id: new ObjectId(itemId) }, { projection: { _id: 1 } });

    if (!itemExists) {
      throw new ApiError(404, "Menu item not found");
    }

    const userId = ObjectId.isValid(req.user.id)
      ? new ObjectId(req.user.id)
      : req.user.id;

    const user = await db
      .collection("users")
      .findOne({ _id: userId }, { projection: { favorites: 1 } });

    if (!user) {
      throw new ApiError(404, "User not found");
    }

    const currentFavs = Array.isArray(user.favorites)
      ? user.favorites.map(String)
      : [];
    const alreadyFavorited = currentFavs.includes(itemId);

    await db.collection("users").updateOne(
      { _id: userId },
      alreadyFavorited
        ? { $pull: { favorites: itemId } }
        : { $addToSet: { favorites: itemId } }
    );

    const isFavorite = !alreadyFavorited;
    sendResponse(res, {
      message: isFavorite ? "Added to favorites" : "Removed from favorites",
      data: { isFavorite },
    });
  } catch (err) {
    next(err);
  }
});

export default router;