import os
import stat
import shutil
import logging
from pathlib import Path
from typing import Tuple, Optional
import git
from app.core.config import settings

logger = logging.getLogger(__name__)

def remove_readonly(func, path, excinfo):
    """
    Error handler for shutil.rmtree on Windows.
    Clears the readonly bit on Git packfiles and objects, then retries deletion.
    """
    try:
        os.chmod(path, stat.S_IWRITE)
        func(path)
    except Exception as e:
        logger.warning(f"Could not force-delete path {path}: {e}")

def delete_cloned_directory(path: Path) -> bool:
    """Safely removes a cloned repository directory from disk."""
    if not path.exists():
        return True
    try:
        shutil.rmtree(path, onerror=remove_readonly)
        logger.info(f"Successfully deleted repository directory: {path}")
        return True
    except Exception as e:
        logger.error(f"Error deleting directory {path}: {e}")
        return False

class GitCloner:
    @staticmethod
    def get_repo_storage_dir(owner: str, name: str, repo_id: int) -> Path:
        """Computes dedicated directory path for storing the cloned repository."""
        base_dir = settings.repositories_abs_path
        base_dir.mkdir(parents=True, exist_ok=True)
        # Unique directory name preventing collision between different repos or re-imports
        folder_name = f"{owner}_{name}_{repo_id}"
        return base_dir / folder_name

    @classmethod
    def clone(
        cls, 
        url: str, 
        owner: str, 
        name: str, 
        repo_id: int, 
        depth: Optional[int] = 50
    ) -> Tuple[Path, str]:
        """
        Clones a public GitHub repository safely.
        Returns: (clone_path, default_branch)
        Raises Exception if cloning fails.
        """
        target_dir = cls.get_repo_storage_dir(owner, name, repo_id)

        # If directory already exists for this ID, clean it up before cloning
        if target_dir.exists():
            delete_cloned_directory(target_dir)

        logger.info(f"Cloning {url} into {target_dir} (depth={depth})...")

        try:
            # Clone using GitPython
            clone_kwargs = {}
            if depth:
                clone_kwargs["depth"] = depth

            repo = git.Repo.clone_from(url, str(target_dir), **clone_kwargs)

            # Determine default branch safely
            default_branch = "main"
            try:
                if repo.active_branch:
                    default_branch = repo.active_branch.name
            except Exception:
                # In detached HEAD or certain shallow clones
                try:
                    for ref in repo.refs:
                        if "HEAD" in ref.name:
                            continue
                        default_branch = ref.name.split("/")[-1]
                        break
                except Exception:
                    default_branch = "main"

            logger.info(f"Cloned successfully. Default branch: {default_branch}")
            return target_dir, default_branch

        except git.GitCommandError as e:
            # Clean up target directory on failure
            delete_cloned_directory(target_dir)
            err_msg = f"Git clone failed: {e.stderr or str(e)}"
            logger.error(err_msg)
            raise RuntimeError(err_msg)
        except Exception as e:
            delete_cloned_directory(target_dir)
            err_msg = f"Unexpected failure cloning repository: {str(e)}"
            logger.error(err_msg)
            raise RuntimeError(err_msg)
